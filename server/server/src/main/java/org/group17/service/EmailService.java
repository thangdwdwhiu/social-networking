package org.group17.service;

import jakarta.annotation.PostConstruct;
import jakarta.enterprise.context.ApplicationScoped;
import jakarta.inject.Inject;
import jakarta.mail.Authenticator;
import jakarta.mail.Message;
import jakarta.mail.Multipart;
import jakarta.mail.PasswordAuthentication;
import jakarta.mail.Session;
import jakarta.mail.Transport;
import jakarta.mail.internet.InternetAddress;
import jakarta.mail.internet.MimeBodyPart;
import jakarta.mail.internet.MimeMessage;
import jakarta.mail.internet.MimeMultipart;
import org.eclipse.microprofile.config.inject.ConfigProperty;
import org.jboss.logging.Logger;

import java.util.Properties;

@ApplicationScoped
public class EmailService {

    private static final Logger LOG = Logger.getLogger(EmailService.class);

    @Inject
    @ConfigProperty(name = "MAIL_USERNAME")
    String username;

    @Inject
    @ConfigProperty(name = "MAIL_PASSWORD")
    String password;

    private Session session;

    @PostConstruct
    void init() {
        Properties props = new Properties();
        props.put("mail.smtp.host", "smtp.gmail.com");
        props.put("mail.smtp.port", "587");
        props.put("mail.smtp.auth", "true");
        props.put("mail.smtp.starttls.enable", "true");
        props.put("mail.smtp.ssl.trust", "smtp.gmail.com");
        props.put("mail.mime.charset", "UTF-8");

        session = Session.getInstance(props, new Authenticator() {
            @Override
            protected PasswordAuthentication getPasswordAuthentication() {
                return new PasswordAuthentication(username, password);
            }
        });
    }

    public void sendPasswordResetEmail(String to, String resetLink) {
        String subject = "\u0110\u1EB7t l\u1EA1i m\u1EADt kh\u1EA9u - Social Network";
        String text = "Vui l\u00F2ng nh\u1EA5n v\u00E0o link sau \u0111\u1EC3 \u0111\u1EB7t l\u1EA1i m\u1EADt kh\u1EA9u: " + resetLink;
        String html = """
            <!DOCTYPE html>
            <html>
            <head><meta charset="UTF-8"></head>
            <body style="margin:0;padding:0;background:#f5f5f5;font-family:Arial,sans-serif">
                <table width="100%%" cellpadding="0" cellspacing="0">
                    <tr>
                        <td align="center" style="padding:40px 20px">
                            <table width="480" cellpadding="0" cellspacing="0" style="background:#fff;border-radius:12px;overflow:hidden;box-shadow:0 2px 12px rgba(0,0,0,0.08)">
                                <tr>
                                    <td style="background:#0288d1;padding:24px;text-align:center">
                                        <h1 style="color:#fff;margin:0;font-size:20px">Social Network</h1>
                                    </td>
                                </tr>
                                <tr>
                                    <td style="padding:32px 24px">
                                        <h2 style="color:#333;font-size:18px;margin:0 0 12px">%s</h2>
                                        <p style="color:#555;line-height:1.6;margin:0 0 20px">%s</p>
                                        <table cellpadding="0" cellspacing="0">
                                            <tr>
                                                <td align="center" style="background:#0288d1;border-radius:8px;padding:12px 32px">
                                                    <a href="%s" style="color:#fff;text-decoration:none;font-size:15px;font-weight:bold;display:inline-block">%s</a>
                                                </td>
                                            </tr>
                                        </table>
                                        <p style="color:#888;font-size:13px;line-height:1.5;margin:20px 0 0">%s</p>
                                        <p style="color:#888;font-size:13px;line-height:1.5;margin:8px 0 0">%s</p>
                                    </td>
                                </tr>
                                <tr>
                                    <td style="background:#fafafa;padding:16px 24px;text-align:center">
                                        <p style="color:#aaa;font-size:12px;margin:0">Social Network &bull; %s</p>
                                    </td>
                                </tr>
                            </table>
                        </td>
                    </tr>
                </table>
            </body>
            </html>
            """.formatted(
                "\u0110\u1EB7t l\u1EA1i m\u1EADt kh\u1EA9u",
                "Ch\u00FAng t\u00F4i nh\u1EADn \u0111\u01B0\u1EE3c y\u00EAu c\u1EA7u \u0111\u1EB7t l\u1EA1i m\u1EADt kh\u1EA9u cho t\u00E0i kho\u1EA3n c\u1EE7a b\u1EA1n. Nh\u1EA5n n\u00FAt b\u00EAn d\u01B0\u1EDBi \u0111\u1EC3 ti\u1EBFp t\u1EE5c:",
                resetLink,
                "\u0110\u1EB7t l\u1EA1i m\u1EADt kh\u1EA9u",
                "Link n\u00E0y c\u00F3 hi\u1EC7u l\u1EF1c trong 15 ph\u00FAt. N\u1EBFu b\u1EA1n kh\u00F4ng y\u00EAu c\u1EA7u \u0111\u1EB7t l\u1EA1i m\u1EADt kh\u1EA9u, h\u00E3y b\u1ECF qua email n\u00E0y.",
                "N\u1EBFu n\u00FAt kh\u00F4ng ho\u1EA1t \u0111\u1ED9ng, h\u00E3y sao ch\u00E9p v\u00E0 d\u00E1n link sau v\u00E0o tr\u00ECnh duy\u1EC7t:",
                resetLink
            );

        try {
            MimeMessage msg = new MimeMessage(session);
            msg.setFrom(new InternetAddress(username));
            msg.setRecipient(Message.RecipientType.TO, new InternetAddress(to));
            msg.setSubject(subject, "UTF-8");

            MimeBodyPart textPart = new MimeBodyPart();
            textPart.setText(text, "UTF-8");

            MimeBodyPart htmlPart = new MimeBodyPart();
            htmlPart.setContent(html, "text/html; charset=UTF-8");

            Multipart multipart = new MimeMultipart("alternative");
            multipart.addBodyPart(textPart);
            multipart.addBodyPart(htmlPart);
            msg.setContent(multipart);

            Transport.send(msg);
        } catch (Exception e) {
            LOG.errorf(e, "FAILED to send email to %s: %s", to, e.getMessage());
            throw new RuntimeException("Kh\u00F4ng th\u1EC3 g\u1EEDi email. L\u1ED7i: " + e.getMessage());
        }
    }
}
