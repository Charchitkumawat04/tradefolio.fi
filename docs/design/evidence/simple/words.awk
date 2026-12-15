# Counts words per "== name" block. A word is a run of non-space characters with at least one letter or digit.
# Lines starting with # are comments. Same rule as docs/design/mocks/simple-render.js.
/^#/ { next }
/^== / { if (name != "") printf "%-45s %d\n", name, n; name = substr($0, 4); n = 0; next }
{ for (i = 1; i <= NF; i++) if ($i ~ /[[:alnum:]]/) n++ }
END { if (name != "") printf "%-45s %d\n", name, n }
