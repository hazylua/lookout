use std::fs::{self, File, OpenOptions};
use std::io::{self, Write as _};
use std::path::{Path, PathBuf};
use std::sync::{Arc, Mutex, PoisonError};
use std::time::SystemTime;

use serde_json::json;

const LARGEST: u64 = 5 * 1024 * 1024;

#[derive(Clone)]
pub struct Log(Arc<Mutex<LogFile>>);

impl Log {
    pub fn open(path: &Path) -> io::Result<Self> {
        Ok(Self(Arc::new(Mutex::new(LogFile::open_up_to(path, LARGEST)?))))
    }

    pub fn write(&self, line: &str) {
        let mut file = self.0.lock().unwrap_or_else(PoisonError::into_inner);
        if let Err(error) = file.write(line) {
            eprintln!("can't write to the log: {error}");
        }
    }

    pub fn problem(&self, event: &str, cause: impl ToString) {
        let time = humantime::format_rfc3339_millis(SystemTime::now()).to_string();
        let line = json!({
            "time": time, "level": "error", "event": event, "cause": cause.to_string(),
        });
        self.write(&line.to_string());
    }
}

struct LogFile {
    path: PathBuf,
    file: File,
    size: u64,
    largest: u64,
}

impl LogFile {
    fn open_up_to(path: &Path, largest: u64) -> io::Result<Self> {
        if let Some(folder) = path.parent() {
            fs::create_dir_all(folder)?;
        }
        let file = append_to(path)?;
        let size = file.metadata()?.len();
        Ok(Self { path: path.to_owned(), file, size, largest })
    }

    fn write(&mut self, line: &str) -> io::Result<()> {
        if self.size >= self.largest {
            fs::rename(&self.path, self.path.with_extension("old.log"))?;
            self.file = append_to(&self.path)?;
            self.size = 0;
        }
        writeln!(self.file, "{line}")?;
        self.size += line.len() as u64 + 1;
        Ok(())
    }
}

fn append_to(path: &Path) -> io::Result<File> {
    OpenOptions::new().create(true).append(true).open(path)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn keeps_one_older_file_when_it_grows_too_large() {
        let folder = tempfile::tempdir().unwrap();
        let path = folder.path().join("logs").join("lookout.log");
        LogFile::open_up_to(&path, 10).unwrap().write("first").unwrap();
        let mut log = LogFile::open_up_to(&path, 10).unwrap();
        for line in ["second", "third", "fourth", "fifth"] {
            log.write(line).unwrap();
        }
        assert_eq!(fs::read_to_string(&path).unwrap(), "fifth\n");
        let older = fs::read_to_string(path.with_extension("old.log")).unwrap();
        assert_eq!(older, "third\nfourth\n");
    }
}
