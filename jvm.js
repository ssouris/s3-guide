// Both clients use the same SDK so a CLI profile works in either language.
function alternatives(java, kotlin) {
  return `<span class="java-only">${java}</span><span class="kotlin-only">${kotlin}</span>`
}

function jvmSnippet(title, java, kotlin) {
  return `<div class="java-only">${snippet('Java · ' + title, java)}</div><div class="kotlin-only">${snippet('Kotlin · ' + title, kotlin)}</div>`
}

function sourcePath(name) {
  return alternatives('src/main/java/' + name + '.java', 'src/main/kotlin/' + name + '.kt')
}

function runGallery(name) {
  return alternatives('gradle --console=plain run -Pentry=' + name, 'gradle --console=plain run -Pentry=' + name + 'Kt')
}

function indentCode(source, n) {
  return source.split('\n').map(line => line ? ' '.repeat(n) + line : '').join('\n')
}

const galleryBuild = `plugins {
    application
    kotlin("jvm") version "2.3.21"
}

repositories { mavenCentral() }
kotlin { jvmToolchain(17) }

dependencies {
    implementation(platform("software.amazon.awssdk:bom:2.61.7"))
    implementation("software.amazon.awssdk:s3")
    runtimeOnly("software.amazon.awssdk:signin")
    runtimeOnly("software.amazon.awssdk:sso")
    runtimeOnly("software.amazon.awssdk:ssooidc")
    runtimeOnly("org.xerial:sqlite-jdbc:3.55.0.0")
}

application {
    mainClass.set(providers.gradleProperty("entry"))
}

tasks.named<JavaExec>("run") {
    standardInput = System.\`in\`
}`

function s3Program(name, javaBody, kotlinBody, uploads = false) {
  const extra = uploads ? 'import software.amazon.awssdk.core.sync.RequestBody;\nimport java.util.*;\nimport static java.nio.charset.StandardCharsets.UTF_8;\n' : ''
  const ktExtra = uploads ? 'import software.amazon.awssdk.core.sync.RequestBody\nimport java.util.UUID\n' : ''
  const java = `import java.net.URI;
import software.amazon.awssdk.auth.credentials.ProfileCredentialsProvider;
import software.amazon.awssdk.regions.Region;
import software.amazon.awssdk.services.s3.S3Client;
import software.amazon.awssdk.services.s3.S3Configuration;
import software.amazon.awssdk.services.s3.model.*;
${extra}
public class ${name} {
    public static void main(String[] args) {
        String bucket = System.getenv("GALLERY_BUCKET");
        String endpoint = System.getenv("GALLERY_ENDPOINT");
        var builder = S3Client.builder()
            .region(Region.of(System.getenv("GALLERY_REGION")))
            .credentialsProvider(ProfileCredentialsProvider.create(
                System.getenv("GALLERY_PROFILE")));

        if (endpoint != null && !endpoint.isBlank()) {
            builder.endpointOverride(URI.create(endpoint))
                .serviceConfiguration(S3Configuration.builder()
                    .pathStyleAccessEnabled(true)
                    .chunkedEncodingEnabled(false)
                    .build());
        }

        try (var storage = builder.build()) {
${indentCode(javaBody, 12)}
        }
    }
}`
  const kotlin = `import java.net.URI
import software.amazon.awssdk.auth.credentials.ProfileCredentialsProvider
import software.amazon.awssdk.regions.Region
import software.amazon.awssdk.services.s3.S3Client
import software.amazon.awssdk.services.s3.S3Configuration
import software.amazon.awssdk.services.s3.model.*
${ktExtra}
fun main() {
    val bucket = requireNotNull(System.getenv("GALLERY_BUCKET"))
    val endpoint = System.getenv("GALLERY_ENDPOINT")
    val builder = S3Client.builder()
        .region(Region.of(System.getenv("GALLERY_REGION")))
        .credentialsProvider(ProfileCredentialsProvider.create(
            System.getenv("GALLERY_PROFILE")))

    if (!endpoint.isNullOrBlank()) {
        builder.endpointOverride(URI.create(endpoint))
            .serviceConfiguration(S3Configuration.builder()
                .pathStyleAccessEnabled(true)
                .chunkedEncodingEnabled(false)
                .build())
    }

    builder.build().use { storage ->
${indentCode(kotlinBody, 8)}
    }
}`
  return jvmSnippet(name, java, kotlin)
}

function languageControls() {
  const java = document.querySelector('#show-java')
  const kotlin = document.querySelector('#show-kotlin')
  function choose(lang) {
    document.body.setAttribute('data-code', lang)
    java.setAttribute('aria-pressed', String(lang === 'java'))
    kotlin.setAttribute('aria-pressed', String(lang === 'kotlin'))
  }
  let preference = 'java'
  try { if (localStorage.getItem('s3-guide-lang') === 'kotlin') preference = 'kotlin' } catch {}
  choose(preference)
  function change(lang) {
    const top = document.querySelector('header').getBoundingClientRect().bottom
    const current = [...document.querySelectorAll('section')].find(el => el.getBoundingClientRect().bottom > top)
    const offset = current?.getBoundingClientRect().top
    choose(lang)
    if (current) window.scrollBy(0, current.getBoundingClientRect().top - offset)
    try { localStorage.setItem('s3-guide-lang',lang) } catch {}
  }
  java.onclick = () => change('java')
  kotlin.onclick = () => change('kotlin')
}
