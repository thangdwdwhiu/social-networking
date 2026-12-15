package org.group17.dto.request;

import lombok.Getter;
import lombok.Setter;

@Getter
@Setter
public class UpdatePostRequest {

    /**
     * Co the de trong neu bai viet da co anh/video; viec kiem tra nguoi dung
     * nam trong PostService (bai chi co text thi van bat buoc noi dung).
     */
    private String content;
}
