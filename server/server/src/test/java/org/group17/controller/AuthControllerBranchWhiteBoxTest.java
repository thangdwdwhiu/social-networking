package org.group17.controller;
import org.group17.dto.request.GoogleLoginRequest;
import org.group17.dto.response.*;
import org.group17.service.*;
import org.group17.security.*;
import org.group17.exception.*;
import org.group17.testutil.*;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.*;
import org.mockito.junit.jupiter.MockitoExtension;
import jakarta.ws.rs.container.ContainerRequestContext;
import jakarta.ws.rs.core.*;
import java.util.Map;
import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class AuthControllerBranchWhiteBoxTest {
    @Mock UserService userService;
    @Mock GoogleAuthService googleAuthService;
    @Mock CurrentUser currentUser;
    @InjectMocks AuthController controller;
    @InjectMocks AuthenticationFilter filter;

    @Test @WhiteBoxCase(id="WB-M01",title="Controller chuyển đúng thông tin thu hồi phiên",owner="MANH",target="AuthController.revokeSession",input="userId=1; sessionId=9; token=current",expected="Response 200, đúng entity; service nhận đúng 3 đối số",path="current user → service revoke → Response.ok")
    void revokeForwardsArguments(){when(currentUser.getUserId()).thenReturn(1L);when(currentUser.getToken()).thenReturn("current");var expected=SessionActionResponse.builder().success(true).build();when(userService.revokeSession(1L,9L,"current")).thenReturn(expected);Response r=controller.revokeSession(9L);assertEquals(200,r.getStatus());assertSame(expected,r.getEntity());verify(userService).revokeSession(1L,9L,"current");}
    @Test @WhiteBoxCase(id="WB-M02",title="Controller chuyển đúng thông tin đăng xuất các phiên",owner="MANH",target="AuthController.logoutAllSessions",input="userId=1; token=current",expected="Response 200 và đúng entity của service",path="current user → logoutAllSessions → Response.ok")
    void logoutAllForwardsArguments(){when(currentUser.getUserId()).thenReturn(1L);when(currentUser.getToken()).thenReturn("current");var entity=SessionActionResponse.builder().success(true).build();when(userService.logoutAllSessions(1L,"current")).thenReturn(entity);Response r=controller.logoutAllSessions();assertEquals(200,r.getStatus());assertSame(entity,r.getEntity());}
    @Test @WhiteBoxCase(id="WB-M03",title="Đăng nhập Google qua controller với service được thay thế",owner="MANH",target="AuthController.googleLogin",input="idToken=test; X-Forwarded-For='10.0.0.1, 10.0.0.2'; secure=true",expected="Gọi authenticate với IP đầu; HTTP200; cookie secure và HttpOnly; không gọi Google thật",path="forwarded != null và not blank → IP đầu → mocked authenticate → cookie NONE")
    void googleControllerUsesForwardedIpAndSecureCookie(){
        WhiteBoxTestSupport.setField(controller,"cookieSecure",true);GoogleLoginRequest req=new GoogleLoginRequest();req.setIdToken("synthetic-google-id-token");
        var result=GoogleAuthResponse.builder().token("synthetic-session-token").build();when(googleAuthService.authenticate("synthetic-google-id-token","UA","10.0.0.1")).thenReturn(result);
        Response r=controller.googleLogin(req,"UA","10.0.0.1, 10.0.0.2","8.8.8.8");assertSame(result,r.getEntity());assertEquals(200,r.getStatus());var cookie=r.getCookies().get("token");assertTrue(cookie.isSecure());assertTrue(cookie.isHttpOnly());assertEquals(NewCookie.SameSite.NONE,cookie.getSameSite());
    }
    @Test @WhiteBoxCase(id="WB-M04",title="IP thiếu hoặc trắng không tạo giá trị giả",owner="MANH",target="AuthController.extractClientIp",input="forwarded=null, realIp='  '; forwarded='', realIp=null",expected="Cả hai trả null",path="forwarded false; realIp null hoặc blank → return null")
    void blankRealIpFallsThrough(){assertNull(WhiteBoxTestSupport.invoke(controller,"extractClientIp",null,"  "));assertNull(WhiteBoxTestSupport.invoke(controller,"extractClientIp","",null));}
    @Test @WhiteBoxCase(id="WB-M05",title="Kiểm tra đầy đủ thuộc tính cookie",owner="MANH",target="AuthController.buildAuthCookie",input="cookieSecure=false rồi true; token tổng hợp",expected="Path=/; maxAge=604800; HttpOnly=true; Secure đúng cấu hình; LAX/NONE tương ứng",path="ternary secure=false/true")
    void cookieFlagsLifetimeAndPath(){for(boolean secure:new boolean[]{false,true}){WhiteBoxTestSupport.setField(controller,"cookieSecure",secure);NewCookie c=(NewCookie)WhiteBoxTestSupport.invoke(controller,"buildAuthCookie","synthetic-token");assertEquals("/",c.getPath());assertEquals(604800,c.getMaxAge());assertTrue(c.isHttpOnly());assertEquals(secure,c.isSecure());assertEquals(secure?NewCookie.SameSite.NONE:NewCookie.SameSite.LAX,c.getSameSite());}}
    @Test @WhiteBoxCase(id="WB-M06",title="Bộ lọc trả đúng mã lỗi thiếu cookie",owner="MANH",target="AuthenticationFilter.filter",input="getCookies trả Map rỗng; đường dẫn /api/v1/posts",expected="abort HTTP401, code=MISSING_AUTH_COOKIE; không gọi service",path="resolveToken=null → abort → return")
    void filterMissingCookieHasPreciseError() throws Exception {var ctx=context(Map.of());filter.filter(ctx);ArgumentCaptor<Response> cap=ArgumentCaptor.forClass(Response.class);verify(ctx).abortWith(cap.capture());assertEquals(401,cap.getValue().getStatus());assertEquals("MISSING_AUTH_COOKIE",((ErrorResponse)cap.getValue().getEntity()).code());verifyNoInteractions(userService,currentUser);}
    @Test @WhiteBoxCase(id="WB-M07",title="Bộ lọc chuyển đúng lỗi phiên hết hạn",owner="MANH",target="AuthenticationFilter.filter",input="cookie=t; requireActiveSession ném SESSION_EXPIRED",expected="abort HTTP401, code=SESSION_EXPIRED; không gán CurrentUser",path="token có → service throw AppException → catch → abort")
    void filterExpiredSessionHasPreciseError() throws Exception {var ctx=context(Map.of("token",new Cookie("token","t")));when(userService.requireActiveSession("t")).thenThrow(new AppException(ErrorCode.SESSION_EXPIRED));filter.filter(ctx);ArgumentCaptor<Response> cap=ArgumentCaptor.forClass(Response.class);verify(ctx).abortWith(cap.capture());assertEquals(401,cap.getValue().getStatus());assertEquals("SESSION_EXPIRED",((ErrorResponse)cap.getValue().getEntity()).code());verifyNoInteractions(currentUser);}
    private ContainerRequestContext context(Map<String,Cookie> cookies){var c=mock(ContainerRequestContext.class);when(c.getCookies()).thenReturn(cookies);var uri=mock(UriInfo.class);when(uri.getPath()).thenReturn("/api/v1/posts");when(c.getUriInfo()).thenReturn(uri);return c;}
}
