import { execFile } from "node:child_process";

const SCRIPT = `
$ErrorActionPreference = 'Stop'
Add-Type -TypeDefinition @"
using System;
using System.Runtime.InteropServices;

[ComImport, Guid("DC1C5A9C-E88A-4dde-A5A1-60F82A20AEF7")]
public class FileOpenDialogRCW {}

[ComImport, Guid("43826d1e-e718-42ee-bc55-a1e261c37bfe"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
public interface IShellItem {
  void BindToHandler(IntPtr pbc, ref Guid bhid, ref Guid riid, out IntPtr ppv);
  void GetParent(out IShellItem ppsi);
  void GetDisplayName(uint sigdnName, out IntPtr ppszName);
  void GetAttributes(uint sfgaoMask, out uint psfgaoAttribs);
  void Compare(IShellItem psi, uint hint, out int piOrder);
}

[ComImport, Guid("42f85136-db7e-439c-85f1-e4075d135fc8"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
public interface IFileDialog {
  [PreserveSig] int Show(IntPtr parent);
  void SetFileTypes(uint cFileTypes, IntPtr rgFilterSpec);
  void SetFileTypeIndex(uint iFileType);
  void GetFileTypeIndex(out uint piFileType);
  void Advise(IntPtr pfde, out uint pdwCookie);
  void Unadvise(uint dwCookie);
  void SetOptions(uint fos);
  void GetOptions(out uint fos);
  void SetDefaultFolder(IShellItem psi);
  void SetFolder(IShellItem psi);
  void GetFolder(out IShellItem ppsi);
  void GetCurrentSelection(out IShellItem ppsi);
  void SetFileName([MarshalAs(UnmanagedType.LPWStr)] string pszName);
  void GetFileName([MarshalAs(UnmanagedType.LPWStr)] out string pszName);
  void SetTitle([MarshalAs(UnmanagedType.LPWStr)] string pszTitle);
  void SetOkButtonLabel([MarshalAs(UnmanagedType.LPWStr)] string pszText);
  void SetFileNameLabel([MarshalAs(UnmanagedType.LPWStr)] string pszLabel);
  void GetResult(out IShellItem ppsi);
  void AddPlace(IShellItem psi, uint fdap);
  void SetDefaultExtension([MarshalAs(UnmanagedType.LPWStr)] string pszDefaultExtension);
  void Close(int hr);
  void SetClientGuid(ref Guid guid);
  void ClearClientData();
  void SetFilter(IntPtr pFilter);
}

public static class ElegirCarpetaWin {
  [DllImport("shell32.dll", CharSet = CharSet.Unicode, PreserveSig = false)]
  static extern void SHCreateItemFromParsingName(string path, IntPtr pbc, ref Guid riid, out IShellItem item);

  public static string Elegir(string inicial) {
    IFileDialog dialog = (IFileDialog)new FileOpenDialogRCW();
    uint opciones;
    dialog.GetOptions(out opciones);
    dialog.SetOptions(opciones | 0x20 | 0x40 | 0x800);
    dialog.SetTitle("Abrir");
    if (!string.IsNullOrWhiteSpace(inicial) && System.IO.Directory.Exists(inicial)) {
      Guid iid = new Guid("43826d1e-e718-42ee-bc55-a1e261c37bfe");
      IShellItem carpeta;
      SHCreateItemFromParsingName(inicial, IntPtr.Zero, ref iid, out carpeta);
      dialog.SetFolder(carpeta);
    }
    int hr = dialog.Show(IntPtr.Zero);
    if (hr == unchecked((int)0x800704C7)) return "";
    if (hr != 0) Marshal.ThrowExceptionForHR(hr);
    IShellItem resultado;
    dialog.GetResult(out resultado);
    IntPtr puntero;
    resultado.GetDisplayName(0x80058000, out puntero);
    string ruta = Marshal.PtrToStringUni(puntero) ?? "";
    Marshal.FreeCoTaskMem(puntero);
    return ruta;
  }
}
"@
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8
Write-Output ([ElegirCarpetaWin]::Elegir($env:ALPODOX_CARPETA))
`;

export function elegirCarpeta(inicial = ""): Promise<string> {
  if (process.platform !== "win32") {
    return Promise.reject(new Error("El explorador de carpetas solo está disponible en esta PC con Windows."));
  }
  return new Promise((resolve, reject) => {
    execFile(
      "powershell.exe",
      ["-NoProfile", "-STA", "-Command", SCRIPT],
      {
        windowsHide: false,
        timeout: 180_000,
        encoding: "utf8",
        env: { ...process.env, ALPODOX_CARPETA: inicial },
      },
      (error, stdout, stderr) => {
        if (error) {
          const detalle = String(stderr ?? "").trim();
          reject(new Error(detalle || "No se pudo abrir el explorador."));
          return;
        }
        resolve(String(stdout ?? "").trim());
      },
    );
  });
}
