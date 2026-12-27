use std::env::consts::EXE_SUFFIX;
use std::path::{Path, PathBuf};
use std::{env, io};

const PORTABLE: &str = "portable.txt";

#[derive(Clone, Debug, PartialEq, Eq)]
pub struct Folders {
    programs: PathBuf,
    data: PathBuf,
}

impl Folders {
    pub fn find() -> io::Result<Self> {
        let program = env::current_exe()?;
        Self::for_program(&program, dirs::data_local_dir()).ok_or(io::ErrorKind::NotFound.into())
    }

    fn for_program(program: &Path, local_data: Option<PathBuf>) -> Option<Self> {
        let programs = program.parent()?.to_owned();
        let data = if programs.join(PORTABLE).exists() {
            programs.join("data")
        } else {
            local_data?.join("lookout")
        };
        Some(Self { programs, data })
    }

    pub fn data(&self) -> &Path {
        &self.data
    }

    pub fn browser(&self) -> PathBuf {
        self.data.join("browser")
    }

    pub fn log(&self) -> PathBuf {
        self.data.join("logs").join("lookout.log")
    }

    pub fn window_place(&self) -> PathBuf {
        self.data.join("window.json")
    }

    pub fn server(&self) -> PathBuf {
        self.programs.join(format!("lookout-server{EXE_SUFFIX}"))
    }

    pub fn media_tool(&self, name: &str) -> PathBuf {
        self.programs.join("ffmpeg").join(format!("{name}{EXE_SUFFIX}"))
    }
}

#[cfg(test)]
mod tests {
    use std::fs;

    use super::*;

    #[test]
    fn keeps_the_data_beside_a_portable_program() {
        let folder = tempfile::tempdir().unwrap();
        let program = folder.path().join("lookout.exe");
        let local = Some(PathBuf::from("local"));
        let find = || Folders::for_program(&program, local.clone()).unwrap();
        assert_eq!(find().data(), Path::new("local").join("lookout"));
        fs::write(folder.path().join(PORTABLE), "").unwrap();
        assert_eq!(find().data(), folder.path().join("data"));
    }
}
