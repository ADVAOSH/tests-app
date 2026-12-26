#!/usr/bin/env bash
# רק ל-CI: ‏Maven Central חוסם לפעמים את השרתים של GitHub ‏(429), אז מורידים את אותן ספריות מהעותק הרשמי של Google.
set -euo pipefail
D="${GRADLE_USER_HOME:-$HOME/.gradle}/init.d"; mkdir -p "$D"
cat > "$D/mirror.gradle" <<'G'
def M='https://maven-central.storage-download.googleapis.com/maven2/'
def sw={ rh -> rh.all { r -> if (r instanceof MavenArtifactRepository && r.url.toString().contains('repo.maven.apache.org')) r.url = M } }
gradle.beforeProject { p -> sw(p.buildscript.repositories); sw(p.repositories) }
beforeSettings { s -> sw(s.pluginManagement.repositories) }
G
