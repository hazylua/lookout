pub const BACKGROUND: &str = "--background";
const QUIT: &str = "--quit";

#[derive(Clone, Copy, Debug, Default, PartialEq, Eq)]
pub struct Options {
    pub is_background: bool,
    pub quits: bool,
}

impl Options {
    pub fn read(arguments: impl IntoIterator<Item = String>) -> Self {
        let mut options = Self::default();
        for argument in arguments {
            match argument.as_str() {
                BACKGROUND => options.is_background = true,
                QUIT => options.quits = true,
                _ => {}
            }
        }
        options
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn read(line: &str) -> Options {
        Options::read(line.split_whitespace().map(str::to_owned))
    }

    #[test]
    fn reads_how_it_was_started() {
        assert_eq!(read(""), Options::default());
        assert!(read("--background").is_background);
        assert!(read("--quit").quits);
    }
}
