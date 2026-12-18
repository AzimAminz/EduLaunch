package my.utem.ftmk.edulaunch.home

import android.app.Activity
import android.os.Bundle
import android.widget.ImageView
import android.widget.LinearLayout
import android.widget.TextView
import androidx.annotation.DrawableRes
import androidx.annotation.StringRes
import androidx.appcompat.app.AppCompatActivity
import androidx.lifecycle.lifecycleScope
import com.google.android.material.button.MaterialButton
import kotlinx.coroutines.launch
import my.utem.ftmk.edulaunch.MainActivity
import my.utem.ftmk.edulaunch.R
import my.utem.ftmk.edulaunch.auth.AccountService
import my.utem.ftmk.edulaunch.merit.MeritStore
import my.utem.ftmk.edulaunch.onboarding.LevelStore
import my.utem.ftmk.edulaunch.ui.openFresh
import my.utem.ftmk.edulaunch.ui.openOnce
import my.utem.ftmk.edulaunch.ui.setUpScreen

/** What a button on a page does. */
sealed interface Go {
    /** Opens another page (or goes back to it if it is further back). */
    data class To(val screen: Class<out Activity>) : Go

    data object SignOut : Go

    /** Not built yet: says "coming soon". */
    data object Soon : Go
}

/** A white card with a heading and a line of text. */
data class Detail(@StringRes val title: Int, @StringRes val body: Int)

/** A button. The first one on a page is navy; the rest are white with a border. [iconAtEnd] puts the icon after the text. */
data class PageAction(
    @StringRes val text: Int,
    @DrawableRes val icon: Int,
    val go: Go,
    val iconAtEnd: Boolean = false,
)

/** Everything one page shows, in the order of the design. */
data class FeaturePage(
    @StringRes val eyebrow: Int,
    @StringRes val title: Int,
    @StringRes val intro: Int,
    @DrawableRes val illustration: Int,
    val activeTab: Tab?,
    val details: List<Detail>,
    val actions: List<PageAction>,
)

/** Shows a [FeaturePage] in activity_feature, with the shared top bar and tabs. */
open class FeaturePageActivity(private val page: FeaturePage) : AppCompatActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        setUpScreen(R.layout.activity_feature)
        setUpChrome(page.activeTab)

        findViewById<TextView>(R.id.eyebrow).setText(page.eyebrow)
        findViewById<TextView>(R.id.title).setText(page.title)
        findViewById<TextView>(R.id.intro).setText(page.intro)
        findViewById<ImageView>(R.id.illustration).setImageResource(page.illustration)

        val details = findViewById<LinearLayout>(R.id.details)
        for (detail in page.details) {
            val card = layoutInflater.inflate(R.layout.item_detail_card, details, false)
            card.findViewById<TextView>(R.id.card_title).setText(detail.title)
            card.findViewById<TextView>(R.id.card_body).setText(detail.body)
            details.addView(card)
        }

        val actions = findViewById<LinearLayout>(R.id.actions)
        page.actions.forEachIndexed { index, action ->
            val layout = if (index == 0) R.layout.item_action_primary else R.layout.item_action_outlined
            val button = layoutInflater.inflate(layout, actions, false) as MaterialButton
            button.setText(action.text)
            button.setIconResource(action.icon)
            button.iconGravity = if (action.iconAtEnd) MaterialButton.ICON_GRAVITY_TEXT_END else MaterialButton.ICON_GRAVITY_TEXT_START
            button.setOnClickListener { run(action) }
            actions.addView(button)
        }
    }

    private fun run(action: PageAction) {
        when (val go = action.go) {
            is Go.To -> openOnce(go.screen)
            Go.SignOut -> lifecycleScope.launch {
                AccountService.signOut()
                LevelStore.clear(this@FeaturePageActivity)
                MeritStore.clear(this@FeaturePageActivity)
                openFresh(MainActivity::class.java)
            }
            Go.Soon -> showComingSoon(getString(action.text))
        }
    }
}
