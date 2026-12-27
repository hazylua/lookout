use std::path::PathBuf;
use std::sync::atomic::{AtomicBool, Ordering};

use tauri::webview::{NewWindowResponse, PageLoadEvent};
use tauri::{
    AppHandle, Manager as _, Url, Webview, WebviewUrl, WebviewWindow, WebviewWindowBuilder,
    WindowEvent,
};
use tauri_plugin_window_state::{AppHandleExt as _, StateFlags};

const LABEL: &str = "main";

pub struct IsWanted(AtomicBool);

impl IsWanted {
    pub fn new(is_wanted: bool) -> Self {
        Self(AtomicBool::new(is_wanted))
    }
}

pub fn remembered() -> StateFlags {
    StateFlags::SIZE | StateFlags::POSITION | StateFlags::MAXIMIZED
}

pub fn open(app: &AppHandle, address: Url, profile: PathBuf) -> tauri::Result<()> {
    let home = address.origin();
    let window = WebviewWindowBuilder::new(app, LABEL, WebviewUrl::External(address))
        .title("lookout")
        .inner_size(1280.0, 800.0)
        .min_inner_size(360.0, 480.0)
        .center()
        .prevent_overflow()
        .visible(false)
        .data_directory(profile)
        .zoom_hotkeys_enabled(true)
        .on_navigation(move |url| {
            let is_home = url.origin() == home;
            if !is_home {
                open_in_browser(url);
            }
            is_home
        })
        .on_new_window(|url, _| {
            open_in_browser(&url);
            NewWindowResponse::Deny
        })
        .on_page_load(|window, page| {
            if page.event() == PageLoadEvent::Finished {
                match_wish(&window);
            }
        })
        .build()?;
    let app = app.clone();
    window.on_window_event(move |event| {
        if let WindowEvent::CloseRequested { api, .. } = event {
            api.prevent_close();
            hide(&app);
        }
    });
    Ok(())
}

pub fn show(app: &AppHandle) {
    app.state::<IsWanted>().0.store(true, Ordering::Release);
    if let Some(window) = app.get_webview_window(LABEL) {
        bring_up(&window);
    }
}

fn hide(app: &AppHandle) {
    app.state::<IsWanted>().0.store(false, Ordering::Release);
    if let Some(window) = app.get_webview_window(LABEL) {
        put_away(&window);
    }
    let _written_again_at_exit = app.save_window_state(remembered());
}

fn match_wish(window: &WebviewWindow) {
    let is_wanted = window.state::<IsWanted>().0.load(Ordering::Acquire);
    if !is_wanted {
        put_away(window);
    } else if !window.is_visible().unwrap_or_default() {
        bring_up(window);
    }
}

fn bring_up(window: &WebviewWindow) {
    let page: &Webview = window.as_ref();
    let _window_closed = page
        .show()
        .and_then(|()| window.unminimize())
        .and_then(|()| window.show())
        .and_then(|()| window.set_focus());
}

fn put_away(window: &WebviewWindow) {
    let page: &Webview = window.as_ref();
    let _window_closed = window.hide().and_then(|()| page.hide());
}

fn open_in_browser(url: &Url) {
    if matches!(url.scheme(), "http" | "https") {
        let _no_browser = open::that_detached(url.as_str());
    }
}
