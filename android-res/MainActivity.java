package __PACKAGE__;

import android.content.res.Configuration;
import android.graphics.Color;
import android.graphics.drawable.ColorDrawable;
import android.os.Bundle;
import android.view.Window;
import android.view.WindowManager;
import androidx.activity.EdgeToEdge;
import androidx.core.view.WindowCompat;
import androidx.core.view.WindowInsetsCompat;
import androidx.core.view.WindowInsetsControllerCompat;
import com.getcapacitor.BridgeActivity;

/**
 * נסיעה היא תמיד לרוחב. לרוחב: מסך מלא בלי פסי המערכת, והמסך לא נכבה.
 * ה-WebView של אנדרואיד לא תומך ב-Wake Lock של הדפדפן, ולכן זה נעשה כאן.
 */
public class MainActivity extends BridgeActivity {

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        EdgeToEdge.enable(this);
        applyDriveMode(getResources().getConfiguration());
    }

    @Override
    public void onConfigurationChanged(Configuration newConfig) {
        super.onConfigurationChanged(newConfig);
        applyDriveMode(newConfig);
    }

    @Override
    public void onWindowFocusChanged(boolean hasFocus) {
        super.onWindowFocusChanged(hasFocus);
        if (hasFocus) applyDriveMode(getResources().getConfiguration());
    }

    private void applyDriveMode(Configuration config) {
        boolean driving = config.orientation == Configuration.ORIENTATION_LANDSCAPE;
        Window window = getWindow();
        WindowInsetsControllerCompat bars = WindowCompat.getInsetsController(window, window.getDecorView());
        // ב-WebView ישן האזור שליד המצלמה ופסי המערכת לא מצויר על ידי הדף, ולכן צובעים אותו בצבע המסך
        window.setBackgroundDrawable(new ColorDrawable(Color.parseColor(driving ? "#111111" : "#F7F1E3")));
        bars.setAppearanceLightStatusBars(!driving);
        bars.setAppearanceLightNavigationBars(!driving);
        if (driving) {
            bars.setSystemBarsBehavior(WindowInsetsControllerCompat.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE);
            bars.hide(WindowInsetsCompat.Type.systemBars());
            window.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        } else {
            bars.show(WindowInsetsCompat.Type.systemBars());
            window.clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        }
    }
}
