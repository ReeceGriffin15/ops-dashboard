package com.marlowefinch.ops;

import java.time.Clock;
import java.time.LocalDate;
import java.time.format.DateTimeParseException;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.List;

/**
 * A closed date range for the query endpoints.
 *
 * Both bounds default to "the last 30 days ending today". Invalid input raises an
 * {@link InvalidRequestException} listing every problem found (TODO-232).
 */
public record DateRange(LocalDate from, LocalDate to) {

    public static final int DEFAULT_DAYS = 30;
    public static final int MAX_SPAN_DAYS = 366;
    public static final int DEFAULT_LIMIT = 20;
    public static final int MAX_LIMIT = 500;

    public static DateRange resolve(String from, String to, Clock clock) {
        List<String> errors = new ArrayList<>();
        DateRange range = resolve(from, to, clock, errors);
        if (!errors.isEmpty()) {
            throw new InvalidRequestException(errors);
        }
        return range;
    }

    /** Validates range and limit together so one request reports all its problems. */
    public static DateRange resolve(String from, String to, String limit, Clock clock, int[] limitOut) {
        List<String> errors = new ArrayList<>();
        DateRange range = resolve(from, to, clock, errors);
        limitOut[0] = parseLimit(limit, errors);
        if (!errors.isEmpty()) {
            throw new InvalidRequestException(errors);
        }
        return range;
    }

    private static DateRange resolve(String from, String to, Clock clock, List<String> errors) {
        LocalDate today = LocalDate.now(clock);
        LocalDate end = blank(to) ? today : parseDate(to, "to", errors);
        LocalDate start = blank(from) ? today.minusDays(DEFAULT_DAYS) : parseDate(from, "from", errors);
        if (start != null && end != null) {
            if (start.isAfter(end)) {
                errors.add("from must be on or before to");
            } else if (ChronoUnit.DAYS.between(start, end) + 1 > MAX_SPAN_DAYS) {
                errors.add("date range must span at most " + MAX_SPAN_DAYS + " days");
            }
        }
        return new DateRange(start, end);
    }

    private static int parseLimit(String limit, List<String> errors) {
        if (blank(limit)) {
            return DEFAULT_LIMIT;
        }
        try {
            int value = Integer.parseInt(limit.trim());
            if (value >= 1 && value <= MAX_LIMIT) {
                return value;
            }
        } catch (NumberFormatException e) {
            // fall through to the error below
        }
        errors.add("limit must be an integer between 1 and " + MAX_LIMIT);
        return DEFAULT_LIMIT;
    }

    private static LocalDate parseDate(String value, String name, List<String> errors) {
        try {
            return LocalDate.parse(value.trim());
        } catch (DateTimeParseException e) {
            errors.add(name + " must be an ISO date (YYYY-MM-DD)");
            return null;
        }
    }

    private static boolean blank(String s) {
        return s == null || s.isBlank();
    }
}
