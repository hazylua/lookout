use tauri::menu::{CheckMenuItem, MenuBuilder, MenuItem};
use tauri::tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent};
use tauri::{App, AppHandle};

use crate::autostart::Autostart;
use crate::log::Log;
use crate::messages::MESSAGES;
use crate::window;

const OPEN: &str = "open";
const START_WITH_WINDOWS: &str = "start-with-windows";
const QUIT: &str = "quit";

pub fn show(app: &App, autostart: Autostart, log: Log) -> tauri::Result<()> {
    let text = &MESSAGES.tray;
    let open = MenuItem::with_id(app, OPEN, &text.open, true, None::<&str>)?;
    let start_with_windows = CheckMenuItem::with_id(
        app,
        START_WITH_WINDOWS,
        &text.start_with_windows,
        true,
        autostart.is_on(),
        None::<&str>,
    )?;
    let quit = MenuItem::with_id(app, QUIT, &text.quit, true, None::<&str>)?;
    let menu = MenuBuilder::new(app)
        .items(&[&open, &start_with_windows])
        .separator()
        .item(&quit)
        .build()?;
    TrayIconBuilder::new()
        .icon(tauri::include_image!("icons/tray.png"))
        .tooltip("lookout")
        .menu(&menu)
        .show_menu_on_left_click(false)
        .on_menu_event(move |app, event| match event.id().as_ref() {
            OPEN => window::show(app),
            START_WITH_WINDOWS => {
                if let Err(error) = autostart.set(!autostart.is_on()) {
                    log.problem("autostart.failed", error);
                }
                let _tray_closed = start_with_windows.set_checked(autostart.is_on());
            }
            QUIT => app.exit(0),
            _ => {}
        })
        .on_tray_icon_event(|tray, event| open_on_click(tray.app_handle(), &event))
        .build(app)?;
    Ok(())
}

fn open_on_click(app: &AppHandle, event: &TrayIconEvent) {
    if let TrayIconEvent::Click {
        button: MouseButton::Left,
        button_state: MouseButtonState::Up,
        ..
    } = event
    {
        window::show(app);
    }
}
