package org.group17.testutil;

import java.lang.annotation.Retention;
import java.lang.annotation.RetentionPolicy;
import java.lang.annotation.Target;
import java.lang.annotation.ElementType;

/** Case metadata used to keep the report traceable to executable assertions. */
@Retention(RetentionPolicy.RUNTIME)
@Target(ElementType.METHOD)
public @interface WhiteBoxCase {
    String id();
    String title();
    String owner();
    String target();
    String input();
    String expected();
    String path();
}
