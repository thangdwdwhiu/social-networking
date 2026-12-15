package org.group17.dto.request;

import lombok.Getter;
import lombok.Setter;

@Getter
@Setter
public class UpdateStorageSettingsRequest {

    private String primaryStorage;

    private Boolean cloudinaryEnabled;
}
