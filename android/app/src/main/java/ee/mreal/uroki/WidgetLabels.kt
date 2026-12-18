package ee.mreal.uroki

import java.time.DayOfWeek
import java.time.LocalDate
import java.time.format.TextStyle
import java.util.Locale

/** Язык виджета совпадает с выбранным в приложении и может отличаться от языка Android. */
internal class WidgetLabels(private val lang: String) {
    val locale = Locale(lang)
    operator fun invoke(ru: String, et: String, en: String): String = when (lang) {
        "et" -> et
        "en" -> en
        else -> ru
    }

    val min = invoke("мин", "min", "min")
    val hour = invoke("ч", "h", "h")
    val today = invoke("Сегодня", "Täna", "Today")
    val change = invoke("замена", "asendus", "changed")
    val average = invoke("СРЕДНИЙ БАЛЛ", "KESKMINE HINNE", "AVERAGE")
    val next = invoke("ДАЛЬШЕ", "EDASI", "NEXT")
    val end = invoke("Конец дня", "Päeva lõpp", "End of day")
    val until = invoke("до", "kuni", "until")

    fun weekday(day: DayOfWeek): String =
        day.getDisplayName(TextStyle.SHORT, locale).trimEnd('.').replaceFirstChar { it.uppercase() }

    fun dayLabel(date: String): String {
        val now = LocalDate.now()
        return when (val day = LocalDate.parse(date)) {
            now -> today
            now.plusDays(1) -> invoke("Завтра", "Homme", "Tomorrow")
            else -> day.dayOfWeek.getDisplayName(TextStyle.FULL, locale).replaceFirstChar { it.uppercase() }
        }
    }

    fun lessons(n: Int): String = when (lang) {
        "en" -> if (n == 1) "lesson" else "lessons"
        "et" -> if (n == 1) "tund" else "tundi"
        else -> when {
            n % 10 == 1 && n % 100 != 11 -> "урок"
            n % 10 in 2..4 && n % 100 !in 12..14 -> "урока"
            else -> "уроков"
        }
    }
}
