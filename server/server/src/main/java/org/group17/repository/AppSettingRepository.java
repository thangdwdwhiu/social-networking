package org.group17.repository;

import io.quarkus.hibernate.orm.panache.PanacheRepository;
import jakarta.enterprise.context.ApplicationScoped;
import org.group17.entity.AppSetting;

@ApplicationScoped
public class AppSettingRepository implements PanacheRepository<AppSetting> {
}
