# S3 Guide

A practical guide to object storage for developers. Follow a photo gallery from its first upload to private sharing, recovery, migration and analytics. The guide covers Amazon S3, Cloudflare R2 and S3-compatible storage, with Java and Kotlin examples.

**[Read the guide](https://ssouris.github.io/s3-guide/)**

**13 chapters · 86 lessons · 13 local experiments**

## Where to start

- **New to object storage?** Chapters 1–3 explain buckets, keys, metadata and endpoints. Start with a caption and see what changes when you overwrite it.
- **Building an application?** Chapters 4–9 cover uploads, listing, access control, conditional reads, versioning and concurrent requests.
- **Working with data?** Chapter 10 shows how to write Parquet files directly to RustFS and query them with DuckDB.
- **Choosing a provider?** Chapters 11–13 cover cost, compatibility, migration and troubleshooting.

## Read locally

Download the repository, extract it and open `index.html` in your browser. The guide is a static site with no build step. Use the Java/Kotlin switch to change examples, or press `/` to search.

## Try a local experiment

Download [rustfs-labs.zip](./rustfs-labs.zip), extract it and open a terminal in the folder containing `lab.sh`. You need Bash, OpenSSL, a JDK (17 or 21), Gradle 8.14.3 and either Docker or RustFS 1.1.0. Leave port 9000 free.

Try [Chapter 7](https://ssouris.github.io/s3-guide/#7-8). The object changes halfway through a download. The experiment checks that a stale request fails with HTTP 412 and the client restarts with the new bytes.

```bash
# Java with RustFS in Docker
bash lab.sh 7

# Kotlin with a native RustFS installation
bash lab.sh --native --kotlin 7
```

Replace `7` with `all` to run every chapter. The launcher creates temporary local storage and credentials, checks each result and removes the lab data on exit. No cloud account is required.

For the separate [DuckDB and Parquet walkthrough](https://ssouris.github.io/s3-guide/#10-9-rustfs-write), download [gallery-lake.zip](./gallery-lake.zip) and follow its README.
