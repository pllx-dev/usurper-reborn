using System;
using System.IO;
using System.Text.RegularExpressions;
using System.Threading.Tasks;
using UsurperRemake.Systems;

/// <summary>Where a bug report ended up. Sent: it reached whoever reads the reports.</summary>
internal readonly record struct BugReportResult(string? Path, bool Sent, bool ServerSide);

/// <summary>
/// Saves in-game bug reports. A server that keeps its own reports sets USURPER_BUG_REPORT_DIR:
/// they are saved in that folder and nothing is posted to the original project.
/// </summary>
internal static class BugReportStore
{
    internal const string DirVariable = "USURPER_BUG_REPORT_DIR";
    private const int MaxNameLength = 40;

    internal static string? ServerDir(string? value) =>
        string.IsNullOrWhiteSpace(value) ? null : value.Trim();

    /// <summary>The random part keeps two reports from the same second apart.</summary>
    internal static string FileName(string? playerName, DateTime now)
    {
        var name = string.IsNullOrWhiteSpace(playerName) ? "unknown" : Regex.Replace(playerName, "[^A-Za-z0-9_-]", "_");
        if (name.Length > MaxNameLength) name = name.Substring(0, MaxNameLength);
        var unique = Guid.NewGuid().ToString("N").Substring(0, 8);
        return $"bug_{now:yyyy-MM-dd_HH-mm-ss}_{name}_{unique}.txt";
    }

    /// <summary>Returns the saved file's path, or null when it could not be saved.</summary>
    internal static string? Save(string dir, string? playerName, string text, DateTime now)
    {
        try
        {
            Directory.CreateDirectory(dir);
            var path = Path.Combine(dir, FileName(playerName, now));
            // Written under another name first, so a reader never sees half a report.
            var partial = path + ".tmp";
            File.WriteAllText(partial, text);
            File.Move(partial, path);
            DebugLogger.Instance?.LogInfo("BUG_REPORT", $"Bug report saved to {path}");
            return path;
        }
        catch (Exception ex)
        {
            DebugLogger.Instance?.LogError("BUG_REPORT", $"Failed to save bug report: {ex.Message}");
            return null;
        }
    }

    internal static async Task<BugReportResult> Deliver(string? serverDir, string defaultDir,
        string? playerName, string text, DateTime now, Func<Task<bool>> postUpstream)
    {
        if (serverDir != null)
        {
            var saved = Save(serverDir, playerName, text, now);
            return new BugReportResult(saved, saved != null, ServerSide: true);
        }

        var local = Save(defaultDir, playerName, text, now);
        return new BugReportResult(local, await postUpstream(), ServerSide: false);
    }
}
