use std::env;

use anyhow::Context as _;
use auto_launch::{AutoLaunch, AutoLaunchBuilder, WindowsEnableMode};

use crate::options::BACKGROUND;

pub struct Autostart(AutoLaunch);

impl Autostart {
    pub fn for_this_program() -> anyhow::Result<Self> {
        Self::named("lookout")
    }

    fn named(name: &str) -> anyhow::Result<Self> {
        let program = env::current_exe()?;
        let program = program.to_str().context("the program's path isn't Unicode")?;
        let entry = AutoLaunchBuilder::new()
            .set_app_name(name)
            .set_app_path(program)
            .set_args(&[BACKGROUND])
            .set_windows_enable_mode(WindowsEnableMode::CurrentUser)
            .build()?;
        Ok(Self(entry))
    }

    pub fn is_on(&self) -> bool {
        self.0.is_enabled().unwrap_or_default()
    }

    pub fn set(&self, is_on: bool) -> auto_launch::Result<()> {
        if is_on { self.0.enable() } else { self.0.disable() }
    }
}

#[cfg(all(test, windows))]
mod tests {
    use super::*;

    #[test]
    fn turns_on_and_off() {
        let autostart = Autostart::named("lookout-test").unwrap();
        autostart.set(true).unwrap();
        assert!(autostart.is_on());
        autostart.set(false).unwrap();
        assert!(!autostart.is_on());
    }
}
