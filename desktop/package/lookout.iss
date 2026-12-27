#define Program "lookout.exe"
#define Server "lookout-server.exe"
#define Data "{localappdata}\lookout"
#define RunKey "Software\Microsoft\Windows\CurrentVersion\Run"

[Setup]
AppId={{9D6156E7-CDF6-4086-8175-2ED50CBF2039}
AppName=lookout
AppVersion={#Version}
AppVerName=lookout {#Version}
AppPublisher=hazylua
AppPublisherURL=https://github.com/hazylua/lookout
AppUpdatesURL=https://github.com/hazylua/lookout/releases
VersionInfoVersion={#Version}
PrivilegesRequired=lowest
DefaultDirName={autopf}\lookout
DisableDirPage=no
DisableProgramGroupPage=yes
ArchitecturesAllowed=x64compatible
ArchitecturesInstallIn64BitMode=x64compatible
MinVersion=10.0.17763
SetupIconFile=..\icons\icon.ico
UninstallDisplayIcon={app}\{#Program}
UninstallDisplayName=lookout
WizardStyle=modern dynamic
Compression=lzma2/max
SolidCompression=yes
CloseApplications=no
OutputDir=..\target\package
OutputBaseFilename=lookout-{#Version}-installer

[Languages]
Name: "en"; MessagesFile: "compiler:Default.isl,locales\en.isl"

[Tasks]
Name: desktop; Description: "{cm:AddDesktopShortcut}"; Flags: unchecked

[InstallDelete]
Type: filesandordirs; Name: "{app}\ffmpeg"
Type: filesandordirs; Name: "{app}\licenses"

[Files]
Source: "{#Source}\*"; DestDir: "{app}"; Flags: ignoreversion recursesubdirs

[Icons]
Name: "{autoprograms}\lookout"; Filename: "{app}\{#Program}"
Name: "{autodesktop}\lookout"; Filename: "{app}\{#Program}"; Tasks: desktop

[Run]
Filename: "{app}\{#Program}"; Description: "{cm:StartLookout}"; Flags: nowait postinstall skipifsilent

[Code]
function IsInUse(Name: String): Boolean;
var
  Stream: TFileStream;
begin
  Result := False;
  if not FileExists(Name) then
    Exit;
  try
    Stream := TFileStream.Create(Name, fmOpenReadWrite or fmShareDenyNone);
    Stream.Free;
  except
    Result := True;
  end;
end;

function QuitLookout: Boolean;
var
  Folder: String;
  Code, Tries: Integer;
begin
  Result := True;
  Folder := ExpandConstant('{app}\');
  if not FileExists(Folder + '{#Program}') then
    Exit;
  Exec(Folder + '{#Program}', '--quit', Folder, SW_HIDE, ewWaitUntilTerminated, Code);
  for Tries := 1 to 20 do
  begin
    if not IsInUse(Folder + '{#Program}') and not IsInUse(Folder + '{#Server}') then
      Exit;
    Sleep(500);
  end;
  Result := False;
end;

function PrepareToInstall(var NeedsRestart: Boolean): String;
begin
  Result := '';
  if not QuitLookout then
    Result := CustomMessage('CantUpdate');
end;

function InitializeUninstall: Boolean;
begin
  Result := QuitLookout;
  if not Result then
    SuppressibleMsgBox(CustomMessage('CantUninstall'), mbError, MB_OK, IDOK);
end;

procedure DeleteData;
var
  Folder: String;
begin
  Folder := ExpandConstant('{#Data}\');
  DelTree(Folder + 'browser', True, True, True);
  DelTree(Folder + 'logs', True, True, True);
  DelTree(Folder + 'snapshots', True, True, True);
  DelTree(Folder + 'sounds', True, True, True);
  DelTree(Folder + 'thumbnails', True, True, True);
  DelTree(Folder + 'lookout.sqlite*', False, True, False);
  DeleteFile(Folder + 'window.json');
  RemoveDir(Folder);
end;

function WantsDataDeleted: Boolean;
begin
  if UninstallSilent then
    Result := ExpandConstant('{param:DELETEDATA|no}') = 'yes'
  else
    Result := MsgBox(CustomMessage('DeleteData'), mbConfirmation, MB_YESNO or MB_DEFBUTTON2) = IDYES;
end;

procedure CurUninstallStepChanged(Step: TUninstallStep);
var
  Command: String;
begin
  if Step <> usUninstall then
    Exit;
  if RegQueryStringValue(HKCU, '{#RunKey}', 'lookout', Command)
    and (Pos(Uppercase(ExpandConstant('{app}\{#Program}')), Uppercase(Command)) > 0) then
    RegDeleteValue(HKCU, '{#RunKey}', 'lookout');
  RemoveDir(ExpandConstant('{userappdata}\dev.hazylua.lookout'));
  if WantsDataDeleted then
    DeleteData;
end;
