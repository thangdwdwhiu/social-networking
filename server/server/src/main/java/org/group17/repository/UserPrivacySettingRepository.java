package org.group17.repository;

import io.quarkus.hibernate.orm.panache.PanacheRepository;
import jakarta.enterprise.context.ApplicationScoped;
import org.group17.entity.UserPrivacySetting;

@ApplicationScoped
public class UserPrivacySettingRepository implements PanacheRepository<UserPrivacySetting> {
}
