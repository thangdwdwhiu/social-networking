package org.group17.service;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.group17.dto.response.SessionResponse;
import org.group17.entity.User;
import org.group17.exception.AppException;
import org.group17.repository.UserRepository;
import org.group17.testutil.WhiteBoxCase;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mindrot.jbcrypt.BCrypt;
import org.mockito.*;
import org.mockito.junit.jupiter.MockitoExtension;
import java.util.Optional;
import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

/** Acceptance-oriented checks retain unmet expectations instead of blessing defects. */
@ExtendWith(MockitoExtension.class)
class PolicyRegressionWhiteBoxTest {
    @Mock UserRepository userRepository;
    @InjectMocks UserService service;

    @Test @WhiteBoxCase(id="WB-C01",title="Tiêu chí nhất quán: họ tên trắng phải bị từ chối",owner="THANG",target="UserService.updateName",input="Tên ban đầu Old; fullName='   '",expected="Theo tiêu chí đề xuất P01: AppException; tên Old giữ nguyên; không persist",path="findUser → thiếu guard isBlank → trim → persist (đường sai lệch)")
    void blankNameMustBeRejectedByProposedConsistencyRule(){
        User u=User.builder().id(1L).fullName("Old").build();when(userRepository.findByIdOptional(1L)).thenReturn(Optional.of(u));
        try {var result=service.updateName(1L,"   ");fail("Actual: success="+result.isSuccess()+", fullName='"+u.getFullName()+"'; expected AppException and unchanged name Old (proposed rule P01)");}
        catch(AppException expected){assertEquals("Old",u.getFullName());verify(userRepository,never()).persist(u);}
    }
    @Test @WhiteBoxCase(id="WB-C02",title="Tiêu chí nhất quán: đổi mật khẩu không nhận 5 ký tự",owner="THANG",target="UserService.changePassword",input="oldPassword=OldPass13! đúng; newPassword=12345",expected="Theo tiêu chí đề xuất P02: từ chối trước khi thay hash, ngưỡng như đăng ký/reset là 6",path="user có → old đúng → thiếu guard length → hash và persist (đường sai lệch)")
    void shortPasswordMustBeRejectedByProposedConsistencyRule(){
        String oldHash=BCrypt.hashpw("OldPass13!",BCrypt.gensalt());User u=User.builder().id(1L).passwordHash(oldHash).build();when(userRepository.findByIdOptional(1L)).thenReturn(Optional.of(u));
        try {var result=service.changePassword(1L,"OldPass13!","12345");fail("Actual: success="+result.isSuccess()+", BCrypt.checkpw(12345, newHash)="+BCrypt.checkpw("12345",u.getPasswordHash())+"; expected rejection of 5 characters (proposed rule P02)");}
        catch(AppException expected){assertEquals(oldHash,u.getPasswordHash());verify(userRepository,never()).persist(u);}
    }
    @Test @WhiteBoxCase(id="WB-C03",title="JSON phiên phải khớp trường giao diện đang đọc",owner="MANH",target="SessionResponse serialization; DeviceSection.tsx",input="SessionResponse(id=1,isCurrentDevice=true); ObjectMapper thật",expected="JSON có isCurrentDevice=true theo hợp đồng client/src/services/auth.service.ts",path="field isCurrentDevice → Lombok getter isCurrentDevice() → Jackson property currentDevice")
    void serializedCurrentDeviceMustMatchFrontendContract() throws Exception {
        var json=new ObjectMapper().valueToTree(SessionResponse.builder().id(1L).isCurrentDevice(true).build());
        assertTrue(json.has("isCurrentDevice")&&json.get("isCurrentDevice").asBoolean(),"Actual JSON: "+json+"; frontend expects isCurrentDevice=true");
    }
}
