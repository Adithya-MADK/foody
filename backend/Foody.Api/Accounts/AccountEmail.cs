using System.Net;
using System.Net.Mail;

namespace Foody;

/// <summary>Sends account emails (verification and password reset links) over SMTP.</summary>
public sealed class AccountEmail(IConfiguration config, IWebHostEnvironment env)
{
    public bool Ready =>
        !string.IsNullOrWhiteSpace(config["Smtp:Host"]) && !string.IsNullOrWhiteSpace(config["Smtp:From"]);

    public async Task Send(string email, string subject, string link)
    {
        if (!Ready)
        {
            throw new RuleException("Account email is temporarily unavailable. Please contact the restaurant.");
        }

        using var client = new SmtpClient(config["Smtp:Host"], config.GetValue("Smtp:Port", 587))
        {
            EnableSsl = config.GetValue("Smtp:UseTls", true),
        };

        var username = config["Smtp:Username"];
        if (!string.IsNullOrEmpty(username))
        {
            client.Credentials = new NetworkCredential(username, config["Smtp:Password"]);
        }
        if (!client.EnableSsl && !env.IsDevelopment())
        {
            throw new InvalidOperationException("SMTP TLS is required.");
        }

        var body = $"""
            FOODY

            {subject}

            Open this secure link:
            {link}

            If you did not request this, you can ignore this message. Never share your link or password.
            """;

        using var message = new MailMessage(config["Smtp:From"]!, email) { Subject = subject, Body = body };
        await client.SendMailAsync(message);
    }
}
