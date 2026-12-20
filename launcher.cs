using System;
using System.Diagnostics;
using System.IO;
using System.Reflection;
using System.Text;

internal static class JiubianLauncher
{
    private static string FindProjectRoot()
    {
        string dir = AppDomain.CurrentDomain.BaseDirectory.TrimEnd(
            Path.DirectorySeparatorChar,
            Path.AltDirectorySeparatorChar
        );
        for (int i = 0; i < 8; i += 1)
        {
            if (!string.IsNullOrEmpty(dir) && File.Exists(Path.Combine(dir, "server.mjs")))
            {
                return dir;
            }
            string parent = Path.GetDirectoryName(dir);
            if (string.IsNullOrEmpty(parent) || parent == dir)
            {
                break;
            }
            dir = parent;
        }
        return null;
    }

    private static string FindNode()
    {
        string programFiles = Environment.GetFolderPath(Environment.SpecialFolder.ProgramFiles);
        string candidate = Path.Combine(programFiles, "nodejs", "node.exe");
        if (File.Exists(candidate))
        {
            return candidate;
        }
        string programFilesX86 = Environment.GetFolderPath(Environment.SpecialFolder.ProgramFilesX86);
        if (!string.IsNullOrEmpty(programFilesX86))
        {
            candidate = Path.Combine(programFilesX86, "nodejs", "node.exe");
            if (File.Exists(candidate))
            {
                return candidate;
            }
        }
        return "node";
    }

    private static string ModeFromExeName()
    {
        string name = Path.GetFileNameWithoutExtension(
            Assembly.GetExecutingAssembly().Location
        );
        if (
            name.IndexOf("单机", StringComparison.OrdinalIgnoreCase) >= 0 ||
            name.IndexOf("solo", StringComparison.OrdinalIgnoreCase) >= 0
        )
        {
            return "solo";
        }
        if (
            name.IndexOf("本地", StringComparison.OrdinalIgnoreCase) >= 0 ||
            name.IndexOf("local", StringComparison.OrdinalIgnoreCase) >= 0
        )
        {
            return "local";
        }
        return "online";
    }

    private static string Quote(string value)
    {
        if (string.IsNullOrEmpty(value))
        {
            return "\"\"";
        }
        if (value.IndexOfAny(new char[] { ' ', '\t', '"' }) < 0)
        {
            return value;
        }
        return "\"" + value.Replace("\\", "\\\\").Replace("\"", "\\\"") + "\"";
    }

    private static void Fail(string message)
    {
        Console.Error.WriteLine(message);
        Console.Error.WriteLine();
        Console.Error.WriteLine("请确认已安装 Node.js，并且本入口放在战九边项目目录里。");
        if (Environment.UserInteractive)
        {
            Console.Error.WriteLine("按任意键退出...");
            Console.ReadKey(true);
        }
    }

    private static int Main(string[] args)
    {
        try
        {
            Console.OutputEncoding = Encoding.UTF8;
        }
        catch
        {
            // 控制台被重定向时忽略编码设置失败
        }

        string root = FindProjectRoot();
        if (root == null)
        {
            Fail("找不到 server.mjs。请把入口 exe 放回战九边项目目录，或重新运行 build-launchers.ps1。");
            return 1;
        }

        string mode = ModeFromExeName();
        string title =
            mode == "solo" ? "战九边 · 单机版" : mode == "local" ? "战九边 · 本地热座" : "战九边 · 联机版";
        try
        {
            Console.Title = title;
        }
        catch
        {
            // 无控制台时忽略
        }

        string extra = "";
        if (args.Length > 0)
        {
            string[] quoted = new string[args.Length];
            for (int i = 0; i < args.Length; i += 1)
            {
                quoted[i] = Quote(args[i]);
            }
            extra = " " + string.Join(" ", quoted);
        }

        string script = Path.Combine(root, "server.mjs");
        ProcessStartInfo startInfo = new ProcessStartInfo();
        startInfo.FileName = FindNode();
        startInfo.Arguments =
            "\"" + script + "\" --mode " + mode + " --open" + extra;
        startInfo.WorkingDirectory = root;
        startInfo.UseShellExecute = false;

        try
        {
            Process child = Process.Start(startInfo);
            if (child == null)
            {
                Fail("无法启动 Node 进程。");
                return 1;
            }
            child.WaitForExit();
            return child.ExitCode;
        }
        catch (Exception error)
        {
            Fail("启动失败：" + error.Message);
            return 1;
        }
    }
}
