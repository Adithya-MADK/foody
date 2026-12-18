using System.Collections.Concurrent;
using System.Net;
using System.Net.Sockets;
using System.Text;
using System.Text.RegularExpressions;

namespace Foody.Tests.Integration;

public sealed record TestMail(string To, string Body)
{
    /// <summary>The one-time token from the "Open this secure link" URL.</summary>
    public string Token(string action)
    {
        var match = Regex.Match(Body, $@"\?action={action}&token=([A-Za-z0-9_-]+)");
        return match.Success ? match.Groups[1].Value : throw new InvalidOperationException($"No {action} link in: {Body}");
    }
}

/// <summary>
/// A minimal SMTP server on localhost. The app's real email code sends to it,
/// so tests read the same message a customer would receive.
/// </summary>
public sealed class TestMailbox : IDisposable
{
    private readonly TcpListener listener = new(IPAddress.Loopback, 0);
    private readonly ConcurrentQueue<TestMail> mails = new();

    public int Port => ((IPEndPoint)listener.LocalEndpoint).Port;

    public TestMailbox()
    {
        listener.Start();
        _ = AcceptAsync();
    }

    public IReadOnlyList<TestMail> To(string email) =>
        mails.Where(m => m.To.Equals(email, StringComparison.OrdinalIgnoreCase)).ToList();

    public void Clear() => mails.Clear();

    public void Dispose() => listener.Stop();

    private async Task AcceptAsync()
    {
        try
        {
            while (true)
            {
                _ = ServeAsync(await listener.AcceptTcpClientAsync());
            }
        }
        catch (Exception e) when (e is SocketException or ObjectDisposedException)
        {
            // The mailbox was closed.
        }
    }

    private async Task ServeAsync(TcpClient client)
    {
        using var _ = client;
        using var reader = new StreamReader(client.GetStream(), Encoding.UTF8);
        await using var writer = new StreamWriter(client.GetStream(), new UTF8Encoding(false)) { NewLine = "\r\n", AutoFlush = true };
        var to = "";

        await writer.WriteLineAsync("220 test mailbox");
        while (await reader.ReadLineAsync() is { } line)
        {
            if (line.StartsWith("RCPT TO:", StringComparison.OrdinalIgnoreCase))
            {
                to = Regex.Match(line, "<(.+?)>").Groups[1].Value;
            }
            else if (line.Equals("DATA", StringComparison.OrdinalIgnoreCase))
            {
                await writer.WriteLineAsync("354 go ahead");
                var message = new StringBuilder();
                while (await reader.ReadLineAsync() is { } part && part != ".")
                {
                    message.Append(part.StartsWith("..") ? part[1..] : part).Append("\r\n");
                }
                // Stored before the reply, so it is readable as soon as the API call returns.
                mails.Enqueue(new TestMail(to, DecodeBody(message.ToString())));
            }
            else if (line.Equals("QUIT", StringComparison.OrdinalIgnoreCase))
            {
                await writer.WriteLineAsync("221 bye");
                return;
            }
            await writer.WriteLineAsync("250 OK");
        }
    }

    private static string DecodeBody(string message)
    {
        var parts = message.Split("\r\n\r\n", 2);
        if (parts[0].Contains("base64", StringComparison.OrdinalIgnoreCase))
        {
            return Encoding.UTF8.GetString(Convert.FromBase64String(parts[1]));
        }
        if (parts[0].Contains("quoted-printable", StringComparison.OrdinalIgnoreCase))
        {
            return Regex.Replace(parts[1].Replace("=\r\n", ""), "=([0-9A-F]{2})", m => ((char)Convert.ToInt32(m.Groups[1].Value, 16)).ToString());
        }
        return parts[1];
    }
}
