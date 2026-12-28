using System;
using System.IO;
using System.Linq;
using System.Threading.Tasks;
using FluentAssertions;
using Xunit;

namespace UsurperReborn.Tests;

/// <summary>
/// Parallax: with USURPER_BUG_REPORT_DIR set, in-game bug reports are saved in that folder and
/// never posted to the original project. Unset, they are saved beside the game and posted.
/// </summary>
public sealed class BugReportStoreTests : IDisposable
{
    private static readonly DateTime Now = new(2026, 12, 28, 10, 11, 12);
    private readonly string _root = Directory.CreateTempSubdirectory("bug-report-store-").FullName;

    public void Dispose() => Directory.Delete(_root, recursive: true);

    private string At(params string[] parts) => Path.Combine(parts.Prepend(_root).ToArray());

    [Theory]
    [InlineData(null, null)]
    [InlineData("", null)]
    [InlineData("  ", null)]
    [InlineData(" /a ", "/a")]
    public void ServerDir_IsNull_WhenUnsetOrBlank(string? value, string? expected)
    {
        BugReportStore.ServerDir(value).Should().Be(expected);
    }

    [Theory]
    [InlineData("../../etc/x y")]
    [InlineData("Ödön")]
    [InlineData("龍")]
    [InlineData("")]
    [InlineData(null)]
    [InlineData("LONG")]
    public void FileName_KeepsOnlySafeCharacters(string? player)
    {
        if (player == "LONG") player = new string('a', 300);

        var name = BugReportStore.FileName(player, Now);

        name.Should().MatchRegex(@"^bug_2026-12-28_10-11-12_[A-Za-z0-9_-]{1,40}_[0-9a-f]{8}\.txt$");
        if (string.IsNullOrEmpty(player)) name.Should().Contain("_unknown_");
    }

    [Fact]
    public void Save_TwoReportsInTheSameSecond_KeepsBoth()
    {
        var first = BugReportStore.Save(_root, "Rook", "first", Now);
        var second = BugReportStore.Save(_root, "Rook", "second", Now);

        File.ReadAllText(first!).Should().Be("first");
        File.ReadAllText(second!).Should().Be("second");
        Directory.GetFiles(_root).Should().HaveCount(2);
    }

    [Fact]
    public void Save_CreatesTheFolder_AndLeavesOnlyTheReport()
    {
        var dir = At("a", "b");

        var path = BugReportStore.Save(dir, "Rook", "text", Now);

        Directory.GetFileSystemEntries(dir).Should().Equal(path);
        path.Should().EndWith(".txt");
    }

    [Fact]
    public async Task Deliver_ServerDirSet_NeverPostsUpstream()
    {
        var posts = 0;

        var result = await BugReportStore.Deliver(At("server"), At("default"), "Rook", "text", Now,
            () => { posts++; return Task.FromResult(true); });

        posts.Should().Be(0);
        result.Sent.Should().BeTrue();
        result.ServerSide.Should().BeTrue();
        Directory.GetFiles(At("server")).Should().Equal(result.Path);
        Directory.Exists(At("default")).Should().BeFalse();
    }

    [Fact]
    public async Task Deliver_ServerDirUnwritable_ReportsFailure_AndNeverPosts()
    {
        var posts = 0;
        File.WriteAllText(At("file"), "");

        var result = await BugReportStore.Deliver(At("file", "reports"), At("default"), "Rook", "text", Now,
            () => { posts++; return Task.FromResult(true); });

        posts.Should().Be(0);
        result.Path.Should().BeNull();
        result.Sent.Should().BeFalse();
        result.ServerSide.Should().BeTrue();
    }

    [Theory]
    [InlineData(true)]
    [InlineData(false)]
    public async Task Deliver_NoServerDir_SavesInDefault_AndPosts(bool posted)
    {
        var posts = 0;

        var result = await BugReportStore.Deliver(null, At("default"), "Rook", "text", Now,
            () => { posts++; return Task.FromResult(posted); });

        posts.Should().Be(1);
        result.Sent.Should().Be(posted);
        result.ServerSide.Should().BeFalse();
        Directory.GetFiles(At("default")).Should().Equal(result.Path);
    }
}
