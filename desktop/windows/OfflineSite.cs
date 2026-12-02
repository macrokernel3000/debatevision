using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.IO;
using System.IO.Compression;
using System.Net;
using System.Net.Sockets;
using System.Text;
using System.Threading;

// URLs only select from a prebuilt resource table. Requests never become filesystem paths.
internal sealed class OfflineSite : IDisposable
{
    private const int Port = 46357;
    private readonly Dictionary<string, byte[]> files = new Dictionary<string, byte[]>(StringComparer.Ordinal);
    private readonly TcpListener listener = new TcpListener(IPAddress.Loopback, Port);
    private readonly SemaphoreSlim connections = new SemaphoreSlim(24);
    private volatile bool stopping;

    private static readonly Dictionary<string, string> types = new Dictionary<string, string>(StringComparer.OrdinalIgnoreCase)
    {
        {".html", "text/html; charset=utf-8"}, {".js", "text/javascript; charset=utf-8"},
        {".css", "text/css; charset=utf-8"}, {".json", "application/json; charset=utf-8"},
        {".svg", "image/svg+xml"}, {".webp", "image/webp"}, {".png", "image/png"},
        {".jpg", "image/jpeg"}, {".jpeg", "image/jpeg"}, {".woff2", "font/woff2"},
        {".ico", "image/x-icon"}
    };

    internal OfflineSite(string pack)
    {
        using (var bundle = ZipFile.OpenRead(pack))
        foreach (var entry in bundle.Entries)
        {
            if (!types.ContainsKey(Path.GetExtension(entry.FullName))) continue;
            using (var input = entry.Open())
            using (var output = new MemoryStream((int)entry.Length))
            {
                input.CopyTo(output);
                files.Add("/" + entry.FullName, output.ToArray());
            }
        }
        if (!files.ContainsKey("/website/index.html") || !files.ContainsKey("/data/generated/decks.js"))
            throw new InvalidDataException("遊戲資源不完整。請重新解壓縮完整試玩包。");
    }

    internal void Start()
    {
        listener.ExclusiveAddressUse = true;
        listener.Start(32);
        var thread = new Thread(Accept) { IsBackground = true };
        thread.Start();
    }

    private void Accept()
    {
        while (!stopping)
        {
            TcpClient client;
            try { client = listener.AcceptTcpClient(); }
            catch (SocketException)
            {
                if (stopping) return;
                // An interrupted accept must not terminate the player's background thread.
                Thread.Sleep(100);
                continue;
            }
            catch (InvalidOperationException) { return; } // Stop can win the race with Accept.
            if (connections.Wait(0)) ThreadPool.QueueUserWorkItem(Serve, client);
            else client.Close();
        }
    }

    private void Serve(object state)
    {
        try
        {
            using (var client = (TcpClient)state)
            using (var stream = client.GetStream())
            {
                client.ReceiveTimeout = 3000;
                client.SendTimeout = 4000;
                string header = ReadHeader(stream);
                if (header == null) { Reply(stream, "400 Bad Request"); return; }
                string[] lines = header.Split(new[] { "\r\n" }, StringSplitOptions.None);
                string[] request = lines[0].Split(' ');
                if (request.Length != 3 || request[2] != "HTTP/1.1" || !request[1].StartsWith("/"))
                { Reply(stream, "400 Bad Request"); return; }
                if (request[0] != "GET" && request[0] != "HEAD")
                { Reply(stream, "405 Method Not Allowed"); return; }
                int hosts = 0;
                for (int i = 1; i < lines.Length; i++)
                {
                    if (!lines[i].StartsWith("Host:", StringComparison.OrdinalIgnoreCase)) continue;
                    if (lines[i].Substring(5).Trim() != "127.0.0.1:" + Port)
                    { Reply(stream, "403 Forbidden"); return; }
                    hosts++;
                }
                if (hosts != 1) { Reply(stream, "400 Bad Request"); return; }
                string path = Uri.UnescapeDataString(request[1].Split('?')[0]);
                if (path == "/") path = "/website/";
                if (path.EndsWith("/")) path += "index.html";
                byte[] content;
                if (!files.TryGetValue(path, out content)) { Reply(stream, "404 Not Found"); return; }
                Reply(stream, "200 OK", types[Path.GetExtension(path)], content, request[0] == "HEAD");
            }
        }
        catch (IOException) { /* A tab may close or cancel a speculative connection. */ }
        catch (SocketException) { }
        catch (InvalidOperationException) { /* The accepted socket may close before GetStream. */ }
        finally { connections.Release(); }
    }

    private static string ReadHeader(NetworkStream stream)
    {
        byte[] bytes = new byte[16384];
        int size = 0;
        var elapsed = Stopwatch.StartNew();
        while (size < bytes.Length && elapsed.ElapsedMilliseconds < 4000)
        {
            int count = stream.Read(bytes, size, bytes.Length - size);
            if (count == 0) return null;
            int start = Math.Max(0, size - 3);
            size += count;
            for (int i = start; i <= size - 4; i++)
                if (bytes[i] == 13 && bytes[i + 1] == 10 && bytes[i + 2] == 13 && bytes[i + 3] == 10)
                    return Encoding.ASCII.GetString(bytes, 0, i);
        }
        return null;
    }

    private static void Reply(NetworkStream stream, string status, string type = "text/plain", byte[] body = null, bool head = false)
    {
        int length = body == null ? 0 : body.Length;
        string header = "HTTP/1.1 " + status + "\r\nContent-Length: " + length + "\r\nContent-Type: " + type +
            "\r\nConnection: close\r\nCache-Control: no-store\r\nX-Content-Type-Options: nosniff" +
            "\r\nContent-Security-Policy: default-src 'self' data: blob:; script-src 'self' 'unsafe-inline'; " +
            "style-src 'self' 'unsafe-inline'; connect-src 'self'; object-src 'none'; frame-ancestors 'none'; base-uri 'self'\r\n\r\n";
        byte[] bytes = Encoding.ASCII.GetBytes(header);
        stream.Write(bytes, 0, bytes.Length);
        if (!head && length > 0) stream.Write(body, 0, length);
    }

    public void Dispose()
    {
        stopping = true;
        listener.Stop();
    }
}
