package org.group17.exception;

import jakarta.ws.rs.core.Response;
import lombok.Getter;

@Getter
public enum ErrorCode {
    VALIDATION_ERROR(Response.Status.BAD_REQUEST, "VALIDATION_ERROR", "Request data is invalid"),
    EMAIL_ALREADY_EXISTS(Response.Status.CONFLICT, "EMAIL_ALREADY_EXISTS", "Email đã tồn tại"),
    INVALID_CREDENTIALS(Response.Status.UNAUTHORIZED, "INVALID_CREDENTIALS", "Sai tài khoản hoặc mật khẩu"),
    MISSING_AUTH_COOKIE(Response.Status.UNAUTHORIZED, "MISSING_AUTH_COOKIE", "Missing authentication cookie"),
    MISSING_AUTH_TOKEN(Response.Status.UNAUTHORIZED, "MISSING_AUTH_TOKEN", "Missing authentication token"),
    INVALID_SESSION(Response.Status.UNAUTHORIZED, "INVALID_SESSION", "Invalid session"),
    SESSION_EXPIRED(Response.Status.UNAUTHORIZED, "SESSION_EXPIRED", "Session expired"),
    POST_NOT_FOUND(Response.Status.NOT_FOUND, "POST_NOT_FOUND", "Post not found"),
    POST_MODIFY_FORBIDDEN(Response.Status.FORBIDDEN, "POST_MODIFY_FORBIDDEN", "You can modify only your own post"),
    CHAT_GROUP_ACCESS_FORBIDDEN(Response.Status.FORBIDDEN, "CHAT_GROUP_ACCESS_FORBIDDEN", "You are not a member of this group"),
    COMMENT_NOT_FOUND(Response.Status.NOT_FOUND, "COMMENT_NOT_FOUND", "Comment not found"),
    COMMENT_DELETE_FORBIDDEN(Response.Status.FORBIDDEN, "COMMENT_DELETE_FORBIDDEN", "You can delete only your own comment"),
    OLD_PASSWORD_INCORRECT(Response.Status.BAD_REQUEST, "OLD_PASSWORD_INCORRECT", "Mật khẩu cũ không đúng"),
    HTTP_ERROR(Response.Status.BAD_REQUEST, "HTTP_ERROR", "Invalid request"),
    INTERNAL_ERROR(Response.Status.INTERNAL_SERVER_ERROR, "INTERNAL_ERROR", "Unexpected server error"),
    GOOGLE_AUTH_FAILED(Response.Status.UNAUTHORIZED, "GOOGLE_AUTH_FAILED", "Xác thực Google thất bại"),
    GOOGLE_EMAIL_NOT_VERIFIED(Response.Status.UNAUTHORIZED, "GOOGLE_EMAIL_NOT_VERIFIED", "Email Google chưa được xác thực"),
    GOOGLE_ACCOUNT_ONLY(Response.Status.BAD_REQUEST, "GOOGLE_ACCOUNT_ONLY", "Tài khoản này chỉ có thể đăng nhập bằng Google"),
    RESET_TOKEN_INVALID(Response.Status.BAD_REQUEST, "RESET_TOKEN_INVALID", "Link đặt lại mật khẩu không hợp lệ hoặc đã hết hạn"),
    EMAIL_NOT_FOUND(Response.Status.NOT_FOUND, "EMAIL_NOT_FOUND", "Email không tồn tại trong hệ thống"),
    PROFILE_UNAVAILABLE(Response.Status.NOT_FOUND, "PROFILE_UNAVAILABLE", "Trang cá nhân không có sẵn"),
    EMAIL_IS_GOOGLE_ACCOUNT(Response.Status.BAD_REQUEST, "EMAIL_IS_GOOGLE_ACCOUNT", "Tài khoản này được đăng nhập bằng Google, không thể đặt lại mật khẩu");

    private final Response.Status status;
    private final String code;
    private final String defaultMessage;

    ErrorCode(Response.Status status, String code, String defaultMessage) {
        this.status = status;
        this.code = code;
        this.defaultMessage = defaultMessage;
    }

    public Response.Status getStatus() {
        return status;
    }

    public String getCode() {
        return code;
    }

    public String getDefaultMessage() {
        return defaultMessage;
    }
}
