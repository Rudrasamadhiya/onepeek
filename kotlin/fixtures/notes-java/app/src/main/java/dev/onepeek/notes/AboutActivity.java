package dev.onepeek.notes;

import android.os.Bundle;
import android.widget.TextView;
import androidx.appcompat.app.AppCompatActivity;

public class AboutActivity extends AppCompatActivity {
    @Override protected void onCreate(Bundle b) {
        super.onCreate(b);
        TextView t = new TextView(this);
        t.setPadding(48, 48, 48, 48);
        t.setTextSize(18);
        t.setText("Pocket Notes 1.0\nMade for the onepeek tests.");
        setContentView(t);
    }
}
