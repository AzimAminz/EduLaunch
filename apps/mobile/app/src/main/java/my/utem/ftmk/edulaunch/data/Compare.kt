package my.utem.ftmk.edulaunch.data

import java.util.Locale

// The rules of "Banding" (apps/web/lib/compare/selection.ts).

/** Programmes compared side by side: at most this many, so the columns stay readable. */
const val MAX_COMPARED = 3

/**
 * The programmes to compare: the ones the student [picked] that are still saved, or with none picked yet the newest
 * saved ones.
 */
fun pickCompared(picked: List<String>?, savedNewestFirst: List<String>): List<String> =
    (picked?.distinct()?.filter { it in savedNewestFirst } ?: savedNewestFirst).take(MAX_COMPARED)

/** A row is marked when its known values are not all the same. */
fun differs(values: List<String?>): Boolean =
    values.filterNot { it.isNullOrEmpty() }.map { it!!.lowercase(Locale.ROOT) }.distinct().size > 1
