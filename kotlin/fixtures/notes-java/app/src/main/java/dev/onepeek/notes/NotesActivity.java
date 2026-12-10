package dev.onepeek.notes;

import android.content.Intent;
import android.os.Bundle;
import androidx.appcompat.app.AppCompatActivity;

public class NotesActivity extends AppCompatActivity {
    @Override protected void onCreate(Bundle b) {
        super.onCreate(b);
        setContentView(R.layout.notes);
        findViewById(R.id.note_groceries).setOnClickListener(v -> open("Groceries", "Milk, eggs, bread."));
        findViewById(R.id.note_ideas).setOnClickListener(v -> open("Ideas", "A notes app that syncs over carrier pigeon."));
        findViewById(R.id.settings).setOnClickListener(v -> startActivity(new Intent(this, SettingsActivity.class)));
    }

    private void open(String title, String body) {
        startActivity(new Intent(this, NoteActivity.class).putExtra("title", title).putExtra("body", body));
    }
}
