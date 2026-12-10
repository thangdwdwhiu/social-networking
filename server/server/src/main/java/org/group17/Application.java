package org.group17;

import io.quarkus.runtime.Quarkus;
import io.quarkus.runtime.annotations.QuarkusMain;

import java.util.TimeZone;

@QuarkusMain
public class Application {
    public static void main(String[] args) {
        // JDBC and Hibernate must interpret timestamp-without-time-zone columns in UTC.
        TimeZone.setDefault(TimeZone.getTimeZone("UTC"));
        Quarkus.run(args);
    }
}
