#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

mod autostart;
mod folders;
mod log;
mod messages;
mod options;
mod server;
mod tray;
mod window;

use std::{env, process};

use rfd::{MessageDialog, MessageLevel};
use tauri::{AppHandle, Manager as _, RunEvent, Url};

use autostart::Autostart;
use folders::Folders;
use log::Log;
use messages::{MESSAGES, fill};
use options::Options;
use server::{News, Server, Setup};
use window::IsWanted;

const WEBVIEW_ADDRESS: &str = "https://developer.microsoft.com/microsoft-edge/webview2/";

fn main() -> anyhow::Result<()> {
    let options = Options::read(env::args().skip(1));
    let folders = Folders::find()?;
    let log = Log::open(&folders.log())?;
    if !options.quits
        && let Err(error) = tauri::webview_version()
    {
        log.problem("webview.missing", error);
        say(&fill(&MESSAGES.errors.webview_missing, &[("address", WEBVIEW_ADDRESS)]));
        process::exit(1);
    }
    let result = run(options, folders.clone(), log.clone());
    if let Err(error) = &result {
        log.problem("app.failed", format!("{error:#}"));
        say_failed(&folders, &error.to_string());
    }
    result
}

fn run(options: Options, folders: Folders, log: Log) -> anyhow::Result<()> {
    let place = tauri_plugin_window_state::Builder::new()
        .with_state_flags(window::remembered())
        .with_filename(folders.window_place().to_string_lossy());
    let app = tauri::Builder::default()
        .plugin(tauri_plugin_single_instance::init(|app, arguments, _| {
            let options = Options::read(arguments.into_iter().skip(1));
            if options.quits {
                app.exit(0);
            } else if !options.is_background {
                window::show(app);
            }
        }))
        .plugin(place.build())
        .manage(IsWanted::new(!options.is_background))
        .setup(move |app| {
            if options.quits {
                process::exit(0);
            }
            tray::show(app, Autostart::for_this_program()?, log.clone())?;
            let key = new_key()?;
            let handle = app.handle().clone();
            let setup = Setup { folders: folders.clone(), log: log.clone(), key: key.clone() };
            app.manage(Server::start(setup, move |news| {
                if let Err(error) = follow(&handle, &folders, &key, news) {
                    log.problem("window.failed", &error);
                    fail(&handle, &folders, &error.to_string());
                }
            }));
            Ok(())
        })
        .build(tauri::generate_context!())?;
    app.run(|app, event| {
        if let RunEvent::Exit = event
            && let Some(server) = app.try_state::<Server>()
        {
            server.stop();
        }
    });
    Ok(())
}

fn follow(app: &AppHandle, folders: &Folders, key: &str, news: News) -> anyhow::Result<()> {
    match news {
        News::Started { port } => {
            let address = Url::parse(&format!("http://127.0.0.1:{port}/desktop/{key}"))?;
            window::open(app, address, folders.browser())?;
        }
        News::PortTaken { port } => {
            say(&fill(&MESSAGES.errors.port_taken, &[("port", &port.to_string())]));
            app.exit(1);
        }
        News::Failed { cause } => fail(app, folders, &cause),
    }
    Ok(())
}

fn fail(app: &AppHandle, folders: &Folders, cause: &str) {
    say_failed(folders, cause);
    app.exit(1);
}

fn say_failed(folders: &Folders, cause: &str) {
    let log = folders.log().display().to_string();
    say(&fill(&MESSAGES.errors.failed, &[("cause", cause), ("log", &log)]));
}

fn say(text: &str) {
    MessageDialog::new()
        .set_level(MessageLevel::Error)
        .set_title("lookout")
        .set_description(text)
        .show();
}

fn new_key() -> Result<String, getrandom::Error> {
    let mut bytes = [0_u8; 32];
    getrandom::fill(&mut bytes)?;
    Ok(bytes.iter().map(|byte| format!("{byte:02x}")).collect())
}
