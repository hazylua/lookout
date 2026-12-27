use std::io::{self, BufRead as _, BufReader};
use std::process::{Child, Command, ExitStatus, Stdio};
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Arc, Mutex, MutexGuard, PoisonError};
use std::thread;
use std::time::{Duration, Instant};

use serde::Deserialize;

use crate::folders::Folders;
use crate::log::Log;

const STOP_PATIENCE: Duration = Duration::from_secs(8);
const STOP_CHECK: Duration = Duration::from_millis(50);
const LONGEST_DELAY: Duration = Duration::from_secs(30);
const STEADY_AFTER: Duration = Duration::from_secs(60);

#[derive(Debug, PartialEq, Eq)]
pub enum News {
    Started { port: u16 },
    PortTaken { port: u16 },
    Failed { cause: String },
}

pub struct Setup {
    pub folders: Folders,
    pub log: Log,
    pub key: String,
}

pub struct Server {
    shared: Arc<Shared>,
}

#[derive(Default)]
struct Shared {
    is_stopping: AtomicBool,
    process: Mutex<Option<Child>>,
}

impl Server {
    pub fn start(setup: Setup, on_news: impl Fn(News) + Send + 'static) -> Self {
        let shared = Arc::new(Shared::default());
        let server = Self { shared: shared.clone() };
        thread::spawn(move || keep_running(&setup, &shared, &on_news));
        server
    }

    pub fn stop(&self) {
        self.shared.is_stopping.store(true, Ordering::Release);
        let Some(mut process) = self.shared.process().take() else { return };
        drop(process.stdin.take());
        let deadline = Instant::now() + STOP_PATIENCE;
        while matches!(process.try_wait(), Ok(None)) {
            if Instant::now() > deadline {
                let _already_ended = process.kill();
                return;
            }
            thread::sleep(STOP_CHECK);
        }
    }
}

impl Shared {
    fn is_stopping(&self) -> bool {
        self.is_stopping.load(Ordering::Acquire)
    }

    fn process(&self) -> MutexGuard<'_, Option<Child>> {
        self.process.lock().unwrap_or_else(PoisonError::into_inner)
    }
}

fn keep_running(setup: &Setup, shared: &Shared, on_news: &impl Fn(News)) {
    let mut has_started = false;
    let mut failures = 0;
    while !shared.is_stopping() {
        let mut taken = None;
        let began = Instant::now();
        let end = run(setup, shared, |news| match news {
            News::Started { .. } if !has_started => {
                has_started = true;
                on_news(news);
            }
            News::PortTaken { port } => taken = Some(port),
            _ => {}
        });
        if shared.is_stopping() {
            return;
        }
        let cause = end.map_or_else(|error| error.to_string(), |status| status.to_string());
        setup.log.problem("server.ended", &cause);
        if !has_started {
            on_news(taken.map_or(News::Failed { cause }, |port| News::PortTaken { port }));
            return;
        }
        failures = if began.elapsed() > STEADY_AFTER { 1 } else { failures + 1 };
        thread::sleep(delay_after(failures));
    }
}

fn run(setup: &Setup, shared: &Shared, mut on_news: impl FnMut(News)) -> io::Result<ExitStatus> {
    let mut process = command(setup).spawn()?;
    let output = process.stderr.take().ok_or(io::ErrorKind::BrokenPipe)?;
    *shared.process() = Some(process);
    if shared.is_stopping() {
        drop(shared.process().take());
    }
    for line in BufReader::new(output).split(b'\n') {
        let line = line?;
        let line = String::from_utf8_lossy(&line);
        setup.log.write(line.trim_end());
        if let Some(news) = read_news(&line) {
            on_news(news);
        }
    }
    let process = shared.process().take();
    process.map_or_else(|| Ok(ExitStatus::default()), |mut process| process.wait())
}

fn command(setup: &Setup) -> Command {
    let folders = &setup.folders;
    let mut command = Command::new(folders.server());
    command
        .current_dir(folders.data())
        .env("NODE_ENV", "production")
        .env("DATA_DIR", folders.data())
        .env("DESKTOP_KEY", &setup.key)
        .stdin(Stdio::piped())
        .stdout(Stdio::null())
        .stderr(Stdio::piped());
    for (variable, name) in [("FFMPEG_PATH", "ffmpeg"), ("FFPROBE_PATH", "ffprobe")] {
        let tool = folders.media_tool(name);
        if tool.exists() {
            command.env(variable, tool);
        }
    }
    hide_console(&mut command);
    command
}

#[cfg(windows)]
fn hide_console(command: &mut Command) {
    use std::os::windows::process::CommandExt as _;

    // https://learn.microsoft.com/windows/win32/procthread/process-creation-flags
    const CREATE_NO_WINDOW: u32 = 0x0800_0000;
    command.creation_flags(CREATE_NO_WINDOW);
}

#[cfg(not(windows))]
fn hide_console(_command: &mut Command) {}

fn read_news(line: &str) -> Option<News> {
    #[derive(Deserialize)]
    struct Line {
        event: String,
        port: u16,
    }
    let Line { event, port } = serde_json::from_str(line).ok()?;
    match event.as_str() {
        "server.started" => Some(News::Started { port }),
        "server.portTaken" => Some(News::PortTaken { port }),
        _ => None,
    }
}

fn delay_after(failures: u32) -> Duration {
    Duration::from_secs(1 << failures.saturating_sub(1).min(5)).min(LONGEST_DELAY)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn reads_what_the_server_says() {
        let started = r#"{"time":"…","level":"info","event":"server.started","port":7878}"#;
        assert_eq!(read_news(started), Some(News::Started { port: 7878 }));
        let taken = r#"{"level":"error","event":"server.portTaken","port":7878}"#;
        assert_eq!(read_news(taken), Some(News::PortTaken { port: 7878 }));
        assert_eq!(read_news(r#"{"level":"info","event":"stream.opened"}"#), None);
        assert_eq!(read_news("error: out of memory"), None);
    }

    #[test]
    fn waits_longer_after_each_failure() {
        let waits = [1, 2, 3, 6, 40].map(|failures| delay_after(failures).as_secs());
        assert_eq!(waits, [1, 2, 4, 30, 30]);
    }
}
