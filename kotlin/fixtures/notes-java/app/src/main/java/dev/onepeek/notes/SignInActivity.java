package dev.onepeek.notes;

import android.content.Intent;
import android.net.Uri;
import android.os.Bundle;
import android.text.Editable;
import android.text.TextWatcher;
import android.widget.Button;
import android.widget.EditText;
import androidx.appcompat.app.AppCompatActivity;

public class SignInActivity extends AppCompatActivity {
    @Override protected void onCreate(Bundle b) {
        super.onCreate(b);
        setContentView(R.layout.sign_in);
        EditText email = findViewById(R.id.email);
        Button go = findViewById(R.id.sign_in);
        email.addTextChangedListener(new TextWatcher() {
            public void beforeTextChanged(CharSequence s, int a, int c, int d) {}
            public void onTextChanged(CharSequence s, int a, int c, int d) { go.setEnabled(s.toString().contains("@")); }
            public void afterTextChanged(Editable s) {}
        });
        go.setOnClickListener(v -> { startActivity(new Intent(this, NotesActivity.class)); finish(); });
        findViewById(R.id.privacy).setOnClickListener(v -> startActivity(new Intent(Intent.ACTION_VIEW, Uri.parse("https://example.com/privacy"))));
    }
}
