package dev.onepeek.notes;

import android.os.Bundle;
import android.widget.TextView;
import androidx.appcompat.app.AppCompatActivity;

public class NoteActivity extends AppCompatActivity {
    @Override protected void onCreate(Bundle b) {
        super.onCreate(b);
        setContentView(R.layout.note);
        setTitle(getIntent().getStringExtra("title"));
        ((TextView) findViewById(R.id.body)).setText(getIntent().getStringExtra("body"));
        findViewById(R.id.delete).setOnClickListener(v -> finish());
    }
}
