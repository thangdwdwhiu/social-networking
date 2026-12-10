package org.group17.service;
import org.group17.entity.*;
import org.group17.repository.*;
import org.group17.testutil.WhiteBoxCase;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.*;
import org.mockito.junit.jupiter.MockitoExtension;
import java.time.LocalDateTime;
import java.util.*;
import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class PasswordResetBranchWhiteBoxTest {
    @Mock UserRepository userRepository;
    @Mock PasswordResetTokenRepository tokenRepository;
    @Mock EmailService emailService;
    @InjectMocks PasswordResetService service;

    @Test @WhiteBoxCase(id="WB-H01",title="Chuẩn hóa email và tạo token có thời hạn 15 phút",owner="HOANG",target="PasswordResetService.requestReset",input="'  A@Example.TEST  '; chưa có token gần đây",expected="Email chữ thường; UUID; isUsed=false; expiresAt trong khoảng now+15 phút; đúng link",path="user có → hash có → recent=false → delete → persist → send")
    void capturesTokenLifetimeAndNormalizedLink() {
        service.clientUrl="http://localhost:13000";
        when(userRepository.findByEmail("a@example.test")).thenReturn(Optional.of(User.builder().passwordHash("hash").build()));
        LocalDateTime before=LocalDateTime.now();service.requestReset("  A@Example.TEST  ");LocalDateTime after=LocalDateTime.now();
        ArgumentCaptor<PasswordResetToken> cap=ArgumentCaptor.forClass(PasswordResetToken.class);
        verify(tokenRepository).persist(cap.capture()); PasswordResetToken token=cap.getValue();
        assertEquals("a@example.test",token.getEmail());assertFalse(token.getIsUsed());assertNotNull(UUID.fromString(token.getToken()));
        assertFalse(token.getExpiresAt().isBefore(before.plusMinutes(15)));assertFalse(token.getExpiresAt().isAfter(after.plusMinutes(15)));
        InOrder order=inOrder(tokenRepository,emailService);
        order.verify(tokenRepository).deleteByEmail("a@example.test");order.verify(tokenRepository).persist(token);
        order.verify(emailService).sendPasswordResetEmail("a@example.test","http://localhost:13000/auth/reset-password?token="+token.getToken());
    }

    @Test @WhiteBoxCase(id="WB-H02",title="Nhánh token gần đây không hủy token đang có",owner="HOANG",target="PasswordResetService.requestReset",input="hasRecentToken=true",expected="Không delete, không persist, không gửi email",path="recent=true → return trước delete")
    void throttleDoesNotDeleteExistingToken() {
        when(userRepository.findByEmail("a@example.test")).thenReturn(Optional.of(User.builder().passwordHash("hash").build()));
        when(tokenRepository.hasRecentToken("a@example.test")).thenReturn(true); service.requestReset("a@example.test");
        verify(tokenRepository,never()).deleteByEmail(anyString());verify(tokenRepository,never()).persist(any(PasswordResetToken.class));verifyNoInteractions(emailService);
    }

    @Test @WhiteBoxCase(id="WB-H03",title="Email gửi lỗi được truyền cho bên gọi",owner="HOANG",target="PasswordResetService.requestReset",input="sendPasswordResetEmail ném IllegalStateException giả lập",expected="Ngoại lệ được truyền; token persist được gọi trước send; chưa xác nhận rollback giao dịch",path="persist → send throws → propagate")
    void mailFailurePropagatesWithoutInventingTransactionResult() {
        when(userRepository.findByEmail("a@example.test")).thenReturn(Optional.of(User.builder().passwordHash("hash").build()));
        doThrow(new IllegalStateException("synthetic-mail-failure")).when(emailService).sendPasswordResetEmail(anyString(),anyString());
        assertEquals("synthetic-mail-failure",assertThrows(IllegalStateException.class,()->service.requestReset("a@example.test")).getMessage());
        verify(tokenRepository).persist(any(PasswordResetToken.class));
    }

    @Test @WhiteBoxCase(id="WB-H04",title="Token không hợp lệ không thay đổi người dùng",owner="HOANG",target="PasswordResetService.resetPassword",input="findValidByToken trả Optional.empty",expected="RESET_TOKEN_INVALID; không truy vấn user, không persist token",path="token absent → orElseThrow → kết thúc")
    void invalidTokenStopsAllFollowingEffects() {
        assertThrows(org.group17.exception.AppException.class,()->service.resetPassword("invalid","NewPassword13!"));
        verifyNoInteractions(userRepository);verify(tokenRepository,never()).persist(any(PasswordResetToken.class));
    }
}
