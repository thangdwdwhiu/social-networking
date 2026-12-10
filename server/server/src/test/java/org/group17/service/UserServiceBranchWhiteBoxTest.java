package org.group17.service;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.group17.dto.request.LoginUserRequest;
import org.group17.entity.*;
import org.group17.exception.*;
import org.group17.repository.*;
import org.group17.testutil.WhiteBoxCase;
import org.group17.testutil.WhiteBoxTestSupport;
import org.group17.websocket.ConnectionRegistry;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.*;
import org.mockito.junit.jupiter.MockitoExtension;
import java.time.*;
import java.util.*;
import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;
import static org.mockito.ArgumentMatchers.*;

@ExtendWith(MockitoExtension.class)
class UserServiceBranchWhiteBoxTest {
    @Mock UserRepository userRepository;
    @Mock SessionRepository sessionRepository;
    @Mock FriendshipRepository friendshipRepository;
    @Mock ConnectionRegistry connectionRegistry;
    @Mock ObjectMapper objectMapper;
    @InjectMocks UserService service;

    @Test @WhiteBoxCase(id="WB-T01",title="Từ chối dấu hiệu tài khoản Google trong mật khẩu",owner="THANG",target="UserService.login",input="passwordHash=__GOOGLE_AUTH__123; email tồn tại",expected="GOOGLE_ACCOUNT_ONLY; không tạo phiên",path="hash != null; startsWith=true → throw")
    void googleMarkerStopsBeforePasswordCheck() {
        User u=User.builder().id(1L).passwordHash("__GOOGLE_AUTH__123").build();
        when(userRepository.findByEmail("a@example.test")).thenReturn(Optional.of(u));
        LoginUserRequest r=new LoginUserRequest(); r.setEmail("a@example.test"); r.setPassword("x");
        assertEquals(ErrorCode.GOOGLE_ACCOUNT_ONLY,assertThrows(AppException.class,()->service.login(r,"UA","IP")).getErrorCode());
        verifyNoInteractions(sessionRepository);
    }

    @Test @WhiteBoxCase(id="WB-T02",title="Phiên không có mốc hết hạn",owner="THANG",target="UserService.requireActiveSession",input="token=t; expiresAt=null; user.id=1",expected="Trả phiên người dùng 1; bỏ qua so sánh thời gian",path="token hợp lệ → session có → expiresAt == null → return")
    void nullExpirySkipsTimeComparison() {
        Session session=Session.builder().id(7L).user(User.builder().id(1L).build()).expiresAt(null).build();
        when(sessionRepository.findActiveByToken("t")).thenReturn(Optional.of(session));
        assertEquals(1L,service.requireActiveSession("t").userId());
    }

    @Test @WhiteBoxCase(id="WB-T03",title="Tạo token sau ba lần trùng",owner="THANG",target="UserService.generateUniqueToken",input="existsByToken: true,true,true,false",expected="Gọi kiểm tra 4 lần; token trả về là UUID hợp lệ",path="do → true → true → true → false → return")
    void tokenLoopRetriesThreeCollisions() {
        when(sessionRepository.existsByToken(anyString())).thenReturn(true,true,true,false);
        String token=(String)WhiteBoxTestSupport.invoke(service,"generateUniqueToken");
        assertNotNull(UUID.fromString(token));
        verify(sessionRepository,times(4)).existsByToken(anyString());
    }

    @Test @WhiteBoxCase(id="WB-T04",title="Ánh xạ trạng thái bị chặn trong hồ sơ",owner="THANG",target="UserService.getProfile",input="friendship.status=blocked; lastSeen có giá trị",expected="friendshipStatus=blocked; lastSeen được giữ",path="accepted=false → blocked=true → return blocked")
    void profileBlockedBranch() { profile("blocked",1L,"blocked"); }

    @Test @WhiteBoxCase(id="WB-T05",title="Ánh xạ lời mời đã gửi",owner="THANG",target="UserService.getProfile",input="pending; requester.id=currentUserId=1",expected="friendshipStatus=pending",path="accepted=false → blocked=false → requester=current → pending")
    void profileOutgoingBranch() { profile("pending",1L,"pending"); }

    @Test @WhiteBoxCase(id="WB-T06",title="Ánh xạ lời mời đã nhận",owner="THANG",target="UserService.getProfile",input="pending; requester.id=2; currentUserId=1",expected="friendshipStatus=received",path="accepted=false → blocked=false → requester!=current → received")
    void profileIncomingBranch() { profile("pending",2L,"received"); }

    private void profile(String status,long requester,String expected) {
        User u=User.builder().id(2L).lastSeen(LocalDateTime.of(2026,10,30,0,0)).build();
        Friendship f=Friendship.builder().status(status).requester(User.builder().id(requester).build()).build();
        when(userRepository.findByIdOptional(2L)).thenReturn(Optional.of(u));
        when(friendshipRepository.findAnyBetween(1L,2L)).thenReturn(Optional.of(f));
        assertEquals(expected,service.getProfile(1L,2L).getFriendshipStatus());
        assertEquals(u.getLastSeen().toString(),service.getProfile(1L,2L).getLastSeen());
    }

    @Test @WhiteBoxCase(id="WB-T07",title="Tiểu sử null được xóa",owner="THANG",target="UserService.updateBio",input="bio=null; tài khoản tồn tại",expected="bio=null và persist đúng tài khoản",path="bio==null → short circuit → set null")
    void nullBioClears() {
        User u=User.builder().id(1L).bio("old").build();
        when(userRepository.findByIdOptional(1L)).thenReturn(Optional.of(u));
        assertNull(service.updateBio(1L,null).getBio()); verify(userRepository).persist(u);
    }

    @Test @WhiteBoxCase(id="WB-T08",title="Tiểu sử có nội dung được cắt khoảng trắng ngoài",owner="THANG",target="UserService.updateBio",input="bio='  Nhóm 13  '",expected="bio='Nhóm 13'; persist đúng tài khoản",path="bio!=null → isBlank=false → trim")
    void nonblankBioIsTrimmed() {
        User u=User.builder().id(1L).build();when(userRepository.findByIdOptional(1L)).thenReturn(Optional.of(u));
        assertEquals("Nhóm 13",service.updateBio(1L,"  Nhóm 13  ").getBio()); verify(userRepository).persist(u);
    }

    @Test @WhiteBoxCase(id="WB-T09",title="Thu hồi thiết bị khác",owner="THANG",target="UserService.revokeSession",input="user sở hữu; session.token=other; currentToken=current",expected="isActive=false; lastActiveAt có giá trị; thông báo thiết bị khác",path="found → owner=true → self=false → persist")
    void revokeOtherDeviceBranch() {
        Session s=Session.builder().id(9L).token("other").isActive(true).user(User.builder().id(1L).build()).build();
        when(sessionRepository.findByIdOptional(9L)).thenReturn(Optional.of(s));
        assertEquals("Đã đăng xuất thiết bị thành công.",service.revokeSession(1L,9L,"current").getMessage());
        assertFalse(s.getIsActive());assertNotNull(s.getLastActiveAt());verify(sessionRepository).persist(s);
    }

    @Test @WhiteBoxCase(id="WB-T10",title="Không có thiết bị khác khi đăng xuất hàng loạt",owner="THANG",target="UserService.logoutAllSessions",input="Danh sách phiên khác rỗng; bộ tuần tự hóa trả JSON logout",expected="Thành công; vòng for chạy 0 lần; gửi sự kiện logout",path="list=[] → for 0 → serialize → send")
    void logoutEmptyListStillBroadcasts() throws Exception {
        when(sessionRepository.listActiveByUserIdExcludingToken(1L,"t")).thenReturn(List.of());
        when(objectMapper.writeValueAsString(any())).thenReturn("{\"type\":\"logout\"}");
        assertTrue(service.logoutAllSessions(1L,"t").isSuccess());
        verify(connectionRegistry).sendToUser(1L,"{\"type\":\"logout\"}");
    }

    @Test @WhiteBoxCase(id="WB-T11",title="Lỗi tuần tự hóa sự kiện đăng xuất được kiểm soát",owner="THANG",target="UserService.sendLogoutWebSocket",input="writeValueAsString ném JsonProcessingException",expected="Không lan truyền ngoại lệ; không gửi sự kiện hỏng",path="try serialize → catch → return")
    void logoutSerializationFailureIsSwallowed() throws Exception {
        when(sessionRepository.listActiveByUserIdExcludingToken(1L,"t")).thenReturn(List.of());
        when(objectMapper.writeValueAsString(any())).thenThrow(new JsonProcessingException("synthetic"){});
        assertTrue(service.logoutAllSessions(1L,"t").isSuccess());verifyNoInteractions(connectionRegistry);
    }

    @Test @WhiteBoxCase(id="WB-T12",title="Vòng lặp thu hồi hai phiên",owner="THANG",target="UserService.logoutAllSessions",input="Hai phiên khác đang active",expected="Cả hai false, cùng mốc lastActiveAt; persist danh sách",path="for 2 lần → kết thúc → broadcast")
    void logoutMultipleSessionsMutatesBoth() {
        Session a=Session.builder().isActive(true).build(),b=Session.builder().isActive(true).build();
        List<Session> list=List.of(a,b);when(sessionRepository.listActiveByUserIdExcludingToken(1L,"t")).thenReturn(list);
        service.logoutAllSessions(1L,"t");assertFalse(a.getIsActive());assertFalse(b.getIsActive());
        assertNotNull(a.getLastActiveAt());assertEquals(a.getLastActiveAt(),b.getLastActiveAt());verify(sessionRepository).persist(list);
    }

    @Test @WhiteBoxCase(id="WB-T13",title="Từ chối cập nhật tài khoản không tồn tại",owner="THANG",target="UserService.findUserOrThrow",input="findByIdOptional rỗng",expected="INVALID_SESSION; không persist",path="Optional.empty → throw")
    void missingUserStopsNameUpdate() {
        when(userRepository.findByIdOptional(9L)).thenReturn(Optional.empty());
        assertEquals(ErrorCode.INVALID_SESSION,assertThrows(AppException.class,()->service.updateName(9L,"Tên")).getErrorCode());
        verify(userRepository,never()).persist(any(User.class));
    }

    @Test @WhiteBoxCase(id="WB-T14",title="Từng điều kiện ngắn mạch kiểm tra ảnh đại diện",owner="THANG",target="UserService.hasAvatarImage",input="null; thiếu path; thiếu tên; tên trắng; size=0; đủ dữ liệu",expected="Năm tình huống đầu false; tình huống cuối true",path="AND: F;T,F;T,T,F;T,T,T,F;T,T,T,T,F; toàn T")
    void avatarPresenceShortCircuitVectors() {
        assertFalse((Boolean)WhiteBoxTestSupport.invoke(service,"hasAvatarImage",new Object[]{null}));
        for(int stop=0;stop<5;stop++) {
            var f=mock(org.jboss.resteasy.reactive.multipart.FileUpload.class);
            lenient().when(f.filePath()).thenReturn(stop==0?null:java.nio.file.Path.of("fixture"));
            lenient().when(f.fileName()).thenReturn(stop==1?null:stop==2?" ":"a.png");
            lenient().when(f.size()).thenReturn(stop==3?0L:1L);
            assertEquals(stop==4,WhiteBoxTestSupport.invoke(service,"hasAvatarImage",f));
        }
    }
}
