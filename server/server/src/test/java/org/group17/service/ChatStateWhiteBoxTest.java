package org.group17.service;
import org.group17.entity.*;
import org.group17.exception.*;
import org.group17.repository.*;
import org.group17.testutil.WhiteBoxCase;
import org.group17.testutil.WhiteBoxTestSupport;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.*;
import org.mockito.junit.jupiter.MockitoExtension;
import java.time.*;
import java.util.*;
import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class ChatStateWhiteBoxTest {
    @Mock GroupMemberRepository groupMemberRepository;
    @Mock MessageRepository messageRepository;
    @InjectMocks ChatGroupService service;

    @Test @WhiteBoxCase(id="WB-H05",title="Người ngoài không đánh dấu hội thoại đã đọc",owner="HOANG",target="ChatGroupService.markAsRead",input="Không tìm thấy GroupMember",expected="VALIDATION_ERROR; không chạm MessageRepository",path="Optional.empty → throw")
    void markReadRejectsNonMember() {
        AppException ex=assertThrows(AppException.class,()->service.markAsRead(1L,2L));assertEquals(ErrorCode.VALIDATION_ERROR,ex.getErrorCode());verifyNoInteractions(messageRepository);
    }
    @Test @WhiteBoxCase(id="WB-H06",title="Cập nhật mốc đã đọc theo UTC",owner="HOANG",target="ChatGroupService.markAsRead",input="GroupMember tồn tại; lastReadAt cũ",expected="lastReadAt nằm giữa hai mốc UTC trước/sau lời gọi",path="member có → setLastReadAt(now UTC)")
    void markReadMutatesUtcTime() {
        GroupMember m=GroupMember.builder().lastReadAt(LocalDateTime.of(2000,1,1,0,0)).build();
        when(groupMemberRepository.findByGroupIdAndUserId(1L,2L)).thenReturn(Optional.of(m));
        LocalDateTime before=LocalDateTime.now(ZoneOffset.UTC);service.markAsRead(1L,2L);LocalDateTime after=LocalDateTime.now(ZoneOffset.UTC);
        assertFalse(m.getLastReadAt().isBefore(before));assertFalse(m.getLastReadAt().isAfter(after));
    }
    @Test @WhiteBoxCase(id="WB-H07",title="Ghim hội thoại chưa ghim",owner="HOANG",target="ChatGroupService.togglePin",input="pinned=false",expected="pinned=true cả entity và kết quả",path="Boolean.TRUE.equals=false → đảo thành true")
    void pinFalseToTrue(){pin(false,true);}
    @Test @WhiteBoxCase(id="WB-H08",title="Bỏ ghim hội thoại đã ghim",owner="HOANG",target="ChatGroupService.togglePin",input="pinned=true",expected="pinned=false cả entity và kết quả",path="Boolean.TRUE.equals=true → đảo thành false")
    void pinTrueToFalse(){pin(true,false);}
    @Test @WhiteBoxCase(id="WB-H09",title="Ghim khi cờ ban đầu null",owner="HOANG",target="ChatGroupService.togglePin",input="pinned=null",expected="pinned=true; không NullPointerException",path="Boolean.TRUE.equals(null)=false → true")
    void pinNullToTrue(){pin(null,true);}
    private void pin(Boolean old,boolean expected){
        GroupMember m=GroupMember.builder().pinned(old).build();when(groupMemberRepository.findByGroupIdAndUserId(1L,2L)).thenReturn(Optional.of(m));
        assertEquals(expected,service.togglePin(1L,2L).get("pinned"));assertEquals(expected,m.getPinned());
    }
    @Test @WhiteBoxCase(id="WB-H10",title="Đếm tin khi thiếu bản ghi thành viên",owner="HOANG",target="ChatGroupService.countUnread",input="member=null; repository count=3",expected="Gọi câu đếm không có mốc thời gian; trả 3 theo nhánh hiện có",path="member==null → OR ngắn mạch → count không lastReadAt")
    void missingMemberCountBranch(){
        when(messageRepository.count("group.id = ?1 AND sender.id != ?2",1L,2L)).thenReturn(3L);
        assertEquals(3L,service.countUnread(1L,2L));
        verify(messageRepository).count("group.id = ?1 AND sender.id != ?2",1L,2L);
    }
    @Test @WhiteBoxCase(id="WB-H11",title="Đếm tin khi chưa có mốc đã đọc",owner="HOANG",target="ChatGroupService.countUnread",input="member có; lastReadAt=null; count=4",expected="Đếm không có mốc thời gian; trả 4",path="member!=null → lastReadAt==null → count toàn bộ tin người khác")
    void nullReadTimeCountBranch(){
        when(groupMemberRepository.findByGroupIdAndUserId(1L,2L)).thenReturn(Optional.of(GroupMember.builder().build()));
        when(messageRepository.count("group.id = ?1 AND sender.id != ?2",1L,2L)).thenReturn(4L);assertEquals(4L,service.countUnread(1L,2L));
    }
    @Test @WhiteBoxCase(id="WB-H12",title="Đếm chỉ tin sau mốc đã đọc",owner="HOANG",target="ChatGroupService.countUnread",input="lastReadAt=2026-10-30T01:00; count=2",expected="Truyền đúng lastReadAt vào điều kiện createdAt >; trả 2",path="member có → time có → count sau mốc")
    void readTimeIsPassedToQuery(){
        LocalDateTime t=LocalDateTime.of(2026,10,30,1,0);when(groupMemberRepository.findByGroupIdAndUserId(1L,2L)).thenReturn(Optional.of(GroupMember.builder().lastReadAt(t).build()));
        when(messageRepository.count("group.id = ?1 AND createdAt > ?2 AND sender.id != ?3",1L,t,2L)).thenReturn(2L);
        assertEquals(2L,service.countUnread(1L,2L));verify(messageRepository).count("group.id = ?1 AND createdAt > ?2 AND sender.id != ?3",1L,t,2L);
    }
    @Test @WhiteBoxCase(id="WB-H13",title="Không gửi tin null hoặc trắng khi không có ảnh",owner="HOANG",target="ChatGroupService.sendMessage",input="content=null rồi '   '; image=null",expected="VALIDATION_ERROR trước kiểm tra thành viên; không persist",path="(null hoặc blank)=true; hasImage=false → throw")
    void emptyMessageStopsBeforeMembership(){
        for(String content:new String[]{null,"   "})assertEquals(ErrorCode.VALIDATION_ERROR,assertThrows(AppException.class,()->service.sendMessage(1L,2L,content,null)).getErrorCode());
        verifyNoInteractions(groupMemberRepository,messageRepository);
    }
    @Test @WhiteBoxCase(id="WB-H14",title="Tin có nội dung nhưng người gửi không thuộc nhóm",owner="HOANG",target="ChatGroupService.sendMessage",input="content='Xin chào'; existsByGroupIdAndUserId=false",expected="VALIDATION_ERROR với thông báo không phải thành viên; không persist",path="nội dung hợp lệ → membership=false → throw")
    void outsiderStopsBeforeDatabaseEntityLookup(){
        AppException ex=assertThrows(AppException.class,()->service.sendMessage(1L,2L,"Xin chào",null));
        assertEquals("You are not a member of this group",ex.getMessage());verifyNoInteractions(messageRepository);
    }
    @Test @WhiteBoxCase(id="WB-H15",title="Các nhánh ngắn mạch kiểm tra ảnh tin nhắn",owner="HOANG",target="ChatGroupService.hasImage",input="null; path null; tên null; tên trắng; size=0; ảnh đủ điều kiện",expected="Lần lượt false,false,false,false,false,true",path="Từng toán hạng AND có nhánh false và trường hợp toàn true")
    void imagePresenceVectors(){
        assertFalse((Boolean)WhiteBoxTestSupport.invoke(service,"hasImage",new Object[]{null}));
        for(int stop=0;stop<5;stop++){
            var f=mock(org.jboss.resteasy.reactive.multipart.FileUpload.class);
            lenient().when(f.filePath()).thenReturn(stop==0?null:java.nio.file.Path.of("fixture"));
            lenient().when(f.fileName()).thenReturn(stop==1?null:stop==2?" ":"a.png");lenient().when(f.size()).thenReturn(stop==3?0L:1L);
            assertEquals(stop==4,WhiteBoxTestSupport.invoke(service,"hasImage",f));
        }
    }
    @Test @WhiteBoxCase(id="WB-H16",title="Ánh xạ thời gian null và thời gian có giá trị",owner="HOANG",target="ChatGroupService.toUtcOffset",input="null; LocalDateTime=2026-10-30T01:00",expected="null; giá trị trả về có offset UTC và cùng giờ theo mã hiện tại",path="value==null true/false; không kết luận chuyển múi giờ dữ liệu DB")
    void utcMappingBothBranches(){
        assertNull(WhiteBoxTestSupport.invoke(service,"toUtcOffset",new Object[]{null}));
        LocalDateTime t=LocalDateTime.of(2026,10,30,1,0);assertEquals(t.atOffset(ZoneOffset.UTC),WhiteBoxTestSupport.invoke(service,"toUtcOffset",t));
    }
}
