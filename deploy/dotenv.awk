# Single-line Compose dotenv assignments. Never evaluate a value in the shell.
# Validate the entire input before accepting a public file or a settings lookup.
function invalid(message) {
    print ".env line " NR ": " message > "/dev/stderr"
    failed = 1
    exit 2
}
{
    sub(/\r$/, "")
    line = $0
    sub(/^[ \t]+/, "", line)
    if (line ~ /^(#|$)/) next
    if (line !~ /^[A-Za-z_][A-Za-z0-9_]*[ \t]*=/) invalid("expected KEY=value")
    key = line
    sub(/[ \t]*=.*/, "", key)
    if (seen[key]++) invalid("duplicate key " key)
    value = substr(line, index(line, "=") + 1)
    sub(/^[ \t]+/, "", value)
    quote = substr(value, 1, 1)
    if (quote == "\"" || quote == "'") {
        # Match an entire quoted value on this line. A continuation could make
        # a line that looks public part of a private multiline secret.
        pattern = "^" quote "([^" quote "\\\\]|\\\\.)*" quote
        if (!match(value, pattern)) invalid("use a single line per value")
        rest = substr(value, RLENGTH + 1)
        if (rest !~ /^[ \t]*(#.*)?$/) invalid("unexpected text after quoted value")
        literal = substr(value, 1, RLENGTH)
        value = substr(value, 2, RLENGTH - 2)
    } else {
        sub(/[ \t]+#.*/, "", value)
        sub(/[ \t]+$/, "", value)
        literal = value
    }
    if (key == get) print value
    # Private pipe to the installed dispatcher. Never send this mode to a log.
    if (parsed) print key "=" value
    if (canonical && (key ~ /^NEXT_PUBLIC_/ || key == "INDEXNOW_KEY") && length(value)) print key "=" value
    if (public_only && key ~ /^NEXT_PUBLIC_[A-Za-z0-9_]+$/) print key "=" literal
}
END {
    if (!failed && get != "" && fallback != "" && !seen[get]) print fallback
}
