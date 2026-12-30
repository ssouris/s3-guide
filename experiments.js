const rustfsExperiments = [
  {
    "title": "Edit a caption two ways",
    "question": "Does saving a new caption always create another object in the album listing?",
    "steps": "Write a caption twice under the same key and count the visible keys. Save the next edit under a new key and read both captions back.",
    "expected": "Current keys after overwrite = 1 | after new key = 2",
    "why": "A key identifies the current object in a bucket. Use separate keys when two revisions need to be independently addressable. An ordinary listing counts current keys and leaves out version history.",
    "try": "Replace caption-v2.txt in the revision key with Caption.txt. It differs from caption.txt only by case. Both names should still appear in the listing.",
    "java": "String key = \"albums/42/caption.txt\";\nString revision = \"albums/42/caption-v2.txt\";\nvar album = ListObjectsV2Request.builder()\n    .bucket(bucket).prefix(\"albums/42/\").build();\n\nLab.put(s3, bucket, key, \"Bay\");\nLab.check(\"Bay\".equals(Lab.read(s3, bucket, key)), \"First caption missing\");\nLab.put(s3, bucket, key, \"Sunset\");\nint sameKey = s3.listObjectsV2(album).contents().size();\nLab.check(sameKey == 1, \"Expected one current key after the edit\");\nLab.check(\"Sunset\".equals(Lab.read(s3, bucket, key)), \"Edit missing\");\n\nLab.put(s3, bucket, revision, \"Sunset over the bay\");\nint newKey = s3.listObjectsV2(album).contents().size();\nLab.check(newKey == 2, \"Expected two current keys\");\nLab.check(\"Sunset\".equals(Lab.read(s3, bucket, key)), \"First key changed\");\nLab.check(\"Sunset over the bay\".equals(Lab.read(s3, bucket, revision)),\n    \"New key missing\");\nLab.say(\"Current keys after overwrite = \" + sameKey + \" | after new key = \" + newKey);",
    "kotlin": "val key = \"albums/42/caption.txt\"\nval revision = \"albums/42/caption-v2.txt\"\nval album = ListObjectsV2Request.builder()\n    .bucket(bucket).prefix(\"albums/42/\").build()\n\nLab.put(s3, bucket, key, \"Bay\")\nLab.check(Lab.read(s3, bucket, key) == \"Bay\", \"First caption missing\")\nLab.put(s3, bucket, key, \"Sunset\")\nval sameKey = s3.listObjectsV2(album).contents().size\nLab.check(sameKey == 1, \"Expected one current key after the edit\")\nLab.check(Lab.read(s3, bucket, key) == \"Sunset\", \"Edit missing\")\n\nLab.put(s3, bucket, revision, \"Sunset over the bay\")\nval newKey = s3.listObjectsV2(album).contents().size\nLab.check(newKey == 2, \"Expected two current keys\")\nLab.check(Lab.read(s3, bucket, key) == \"Sunset\", \"First key changed\")\nLab.check(Lab.read(s3, bucket, revision) == \"Sunset over the bay\",\n    \"New key missing\")\nLab.say(\"Current keys after overwrite = \" + sameKey + \" | after new key = \" + newKey)"
  },
  {
    "title": "Inspect two identical captions",
    "question": "Can two objects hold the same bytes and report different album IDs?",
    "steps": "Store Café in two albums with different album-id metadata. Use HeadObject to read each ID, content type and byte length without downloading the caption.",
    "expected": "Album IDs = [42, 43] | bytes per caption = 5",
    "why": "Each object carries its own metadata. The four letters in Café take five UTF-8 bytes because é needs two bytes. Content length measures bytes.",
    "try": "Replace Café with Cafe and rerun. The IDs stay the same and each caption shrinks to four bytes.",
    "java": "String caption = \"Café\";\nint bytes = caption.getBytes(UTF_8).length;\nvar albumIds = new ArrayList<String>();\nfor (String album : List.of(\"42\", \"43\")) {\n    String key = \"albums/\" + album + \"/caption.txt\";\n    var upload = PutObjectRequest.builder()\n        .bucket(bucket).key(key).contentType(\"text/plain\")\n        .metadata(Map.of(\"album-id\", album)).build();\n    s3.putObject(upload, RequestBody.fromString(caption, UTF_8));\n\n    var head = s3.headObject(HeadObjectRequest.builder()\n        .bucket(bucket).key(key).build());\n    String id = head.metadata().get(\"album-id\");\n    Lab.check(album.equals(id), \"Album ID mismatch\");\n    Lab.check(head.contentLength() == bytes, \"Byte length mismatch\");\n    Lab.check(\"text/plain\".equals(head.contentType()), \"Content type mismatch\");\n    albumIds.add(id);\n}\nLab.say(\"Album IDs = \" + albumIds + \" | bytes per caption = \" + bytes);",
    "kotlin": "val caption = \"Café\"\nval bytes = caption.toByteArray(UTF_8).size.toLong()\nval albumIds = mutableListOf<String>()\nfor (album in listOf(\"42\", \"43\")) {\n    val key = \"albums/\" + album + \"/caption.txt\"\n    val upload = PutObjectRequest.builder()\n        .bucket(bucket).key(key).contentType(\"text/plain\")\n        .metadata(mapOf(\"album-id\" to album)).build()\n    s3.putObject(upload, RequestBody.fromString(caption, UTF_8))\n\n    val head = s3.headObject(HeadObjectRequest.builder()\n        .bucket(bucket).key(key).build())\n    val id = head.metadata().get(\"album-id\")\n    Lab.check(album == id, \"Album ID mismatch\")\n    Lab.check(head.contentLength() == bytes, \"Byte length mismatch\")\n    Lab.check(head.contentType() == \"text/plain\", \"Content type mismatch\")\n    albumIds.add(requireNotNull(id))\n}\nLab.say(\"Album IDs = \" + albumIds + \" | bytes per caption = \" + bytes)"
  },
  {
    "title": "Check your first local connection",
    "question": "Can a fresh client reach the bucket and read back the exact bytes it wrote?",
    "steps": "Check the bucket, upload the Chapter 3 caption with its final newline, inspect its length with HEAD and read it back through the same endpoint.",
    "expected": "Bucket 200 | HEAD 21 bytes | Caption matches",
    "why": "A successful bucket check confirms the endpoint and credentials are usable. The length and text checks also exercise the write and read paths. A missing newline changes the byte count.",
    "try": "Remove the final newline from the caption. Watch the size check fail, then change the expected length to 20 and rerun.",
    "java": "int status = s3.headBucket(HeadBucketRequest.builder()\n    .bucket(bucket).build()).sdkHttpResponse().statusCode();\nLab.check(status == 200, \"Bucket check failed\");\nString key = \"practice/42/caption.txt\";\nString caption = \"Sunset over the bay.\\n\";\nLab.put(s3, bucket, key, caption);\n\nlong bytes = s3.headObject(HeadObjectRequest.builder()\n    .bucket(bucket).key(key).build()).contentLength();\nLab.check(bytes == 21, \"Expected 21 bytes, got \" + bytes);\nLab.check(caption.equals(Lab.read(s3, bucket, key)), \"Caption mismatch\");\nLab.say(\"Bucket \" + status + \" | HEAD \" + bytes + \" bytes | Caption matches\");",
    "kotlin": "val status = s3.headBucket(HeadBucketRequest.builder()\n    .bucket(bucket).build()).sdkHttpResponse().statusCode()\nLab.check(status == 200, \"Bucket check failed\")\nval key = \"practice/42/caption.txt\"\nval caption = \"Sunset over the bay.\\n\"\nLab.put(s3, bucket, key, caption)\n\nval bytes = s3.headObject(HeadObjectRequest.builder()\n    .bucket(bucket).key(key).build()).contentLength()\nLab.check(bytes == 21L, \"Expected 21 bytes, got \" + bytes)\nLab.check(caption == Lab.read(s3, bucket, key), \"Caption mismatch\")\nLab.say(\"Bucket \" + status + \" | HEAD \" + bytes + \" bytes | Caption matches\")"
  },
  {
    "title": "Pause a move after the copy",
    "question": "What can a reader see halfway through moving a caption?",
    "steps": "Copy draft.txt to caption.txt and read both objects. Only after the bytes match, delete the draft and check the remaining key.",
    "expected": "Keys after copy = 2 | after delete = 1",
    "why": "The copy and delete are separate operations. If a worker stops between them, both keys can remain visible. A retry should verify the destination before removing the source.",
    "try": "Change the destination to albums/42/published/caption.txt. The listing still finds it because the prefix includes nested keys.",
    "java": "String draft = \"albums/42/draft.txt\";\nString published = \"albums/42/caption.txt\";\nString text = \"Sunset over the bay\";\nvar album = ListObjectsV2Request.builder()\n    .bucket(bucket).prefix(\"albums/42/\").build();\nLab.put(s3, bucket, draft, text);\n\ns3.copyObject(CopyObjectRequest.builder()\n    .sourceBucket(bucket).sourceKey(draft)\n    .destinationBucket(bucket).destinationKey(published).build());\nint copied = s3.listObjectsV2(album).contents().size();\nLab.check(copied == 2, \"Expected both keys before deletion\");\nLab.check(text.equals(Lab.read(s3, bucket, draft)), \"Draft missing\");\nLab.check(text.equals(Lab.read(s3, bucket, published)), \"Copy mismatch\");\n\ns3.deleteObject(DeleteObjectRequest.builder()\n    .bucket(bucket).key(draft).build());\nvar remaining = s3.listObjectsV2(album).contents();\nLab.check(remaining.size() == 1 && published.equals(remaining.get(0).key()),\n    \"Expected only the published caption\");\nLab.check(text.equals(Lab.read(s3, bucket, published)), \"Caption changed\");\nLab.say(\"Keys after copy = \" + copied + \" | after delete = \" + remaining.size());",
    "kotlin": "val draft = \"albums/42/draft.txt\"\nval published = \"albums/42/caption.txt\"\nval text = \"Sunset over the bay\"\nval album = ListObjectsV2Request.builder()\n    .bucket(bucket).prefix(\"albums/42/\").build()\nLab.put(s3, bucket, draft, text)\n\ns3.copyObject(CopyObjectRequest.builder()\n    .sourceBucket(bucket).sourceKey(draft)\n    .destinationBucket(bucket).destinationKey(published).build())\nval copied = s3.listObjectsV2(album).contents().size\nLab.check(copied == 2, \"Expected both keys before deletion\")\nLab.check(Lab.read(s3, bucket, draft) == text, \"Draft missing\")\nLab.check(Lab.read(s3, bucket, published) == text, \"Copy mismatch\")\n\ns3.deleteObject(DeleteObjectRequest.builder()\n    .bucket(bucket).key(draft).build())\nval remaining = s3.listObjectsV2(album).contents()\nLab.check(remaining.size == 1 && remaining.first().key() == published,\n    \"Expected only the published caption\")\nLab.check(Lab.read(s3, bucket, published) == text, \"Caption changed\")\nLab.say(\"Keys after copy = \" + copied + \" | after delete = \" + remaining.size)"
  },
  {
    "title": "Keep album 420 out of album 42",
    "question": "Which keys match albums/42, and what changes when you add a slash?",
    "steps": "Create four objects across albums 42 and 420. List with and without the trailing slash, then add a slash delimiter to group nested previews.",
    "expected": "Loose = 4 | scoped = 3 | direct keys = 1 | groups = 1",
    "why": "A prefix matches literal characters. The final slash marks the end of the album ID. A delimiter groups both previews under one common prefix. Enforce access separately with a policy.",
    "try": "Add previews/medium.txt to album 42. Update the broad and scoped count checks to five and four. The extra preview belongs to the existing group.",
    "java": "String base = \"albums/42\";\nString album = base + \"/\";\nLab.put(s3, bucket, album + \"caption.txt\", \"Sunset\");\nLab.put(s3, bucket, album + \"previews/small.txt\", \"480\");\nLab.put(s3, bucket, album + \"previews/large.txt\", \"1600\");\nLab.put(s3, bucket, \"albums/420/caption.txt\", \"Harbor\");\n\nvar loose = ListObjectsV2Request.builder().bucket(bucket).prefix(base).build();\nvar exact = loose.toBuilder().prefix(album).build();\nvar grouped = exact.toBuilder().delimiter(\"/\").build();\nvar broad = s3.listObjectsV2(loose).contents();\nvar scoped = s3.listObjectsV2(exact).contents();\nvar page = s3.listObjectsV2(grouped);\nLab.check(broad.size() == 4 && scoped.size() == 3, \"Wrong prefix counts\");\nLab.check(scoped.stream().allMatch(item -> item.key().startsWith(album)),\n    \"Another album leaked into the listing\");\nLab.check(page.contents().size() == 1 &&\n    (album + \"caption.txt\").equals(page.contents().get(0).key()), \"Wrong direct key\");\nLab.check(page.commonPrefixes().size() == 1 &&\n    (album + \"previews/\").equals(page.commonPrefixes().get(0).prefix()), \"Wrong group\");\nLab.say(\"Loose = \" + broad.size() + \" | scoped = \" + scoped.size()\n    + \" | direct keys = \" + page.contents().size()\n    + \" | groups = \" + page.commonPrefixes().size());",
    "kotlin": "val base = \"albums/42\"\nval album = base + \"/\"\nLab.put(s3, bucket, album + \"caption.txt\", \"Sunset\")\nLab.put(s3, bucket, album + \"previews/small.txt\", \"480\")\nLab.put(s3, bucket, album + \"previews/large.txt\", \"1600\")\nLab.put(s3, bucket, \"albums/420/caption.txt\", \"Harbor\")\n\nval loose = ListObjectsV2Request.builder().bucket(bucket).prefix(base).build()\nval exact = loose.toBuilder().prefix(album).build()\nval grouped = exact.toBuilder().delimiter(\"/\").build()\nval broad = s3.listObjectsV2(loose).contents()\nval scoped = s3.listObjectsV2(exact).contents()\nval page = s3.listObjectsV2(grouped)\nLab.check(broad.size == 4 && scoped.size == 3, \"Wrong prefix counts\")\nLab.check(scoped.all { it.key().startsWith(album) },\n    \"Another album leaked into the listing\")\nLab.check(page.contents().size == 1 &&\n    page.contents().first().key() == album + \"caption.txt\", \"Wrong direct key\")\nLab.check(page.commonPrefixes().size == 1 &&\n    page.commonPrefixes().first().prefix() == album + \"previews/\", \"Wrong group\")\nLab.say(\"Loose = \" + broad.size + \" | scoped = \" + scoped.size\n    + \" | direct keys = \" + page.contents().size\n    + \" | groups = \" + page.commonPrefixes().size)"
  },
  {
    "title": "Read a private proof as a guest",
    "question": "Can someone who knows the exact key open a private proof?",
    "steps": "Upload a proof to a private bucket. Send the same GET anonymously and with the lab’s signed client, then compare the status codes and verify the returned text.",
    "expected": "Anonymous 403 | Signed 200",
    "why": "A key identifies the proof. RustFS also checks who may read it. Test both a permitted request and a denied one before sharing a gallery.",
    "try": "Change only the guest’s GET to use s3. Run again and watch the denial check catch the accidental use of the signed client.",
    "java": "String key = \"albums/42/proof.txt\";\nLab.put(s3, bucket, key, \"Private proof\");\nvar request = GetObjectRequest.builder().bucket(bucket).key(key).build();\n\nint guestStatus;\ntry (var guest = Lab.anonymous()) {\n    try {\n        guestStatus = guest.getObjectAsBytes(request).response()\n            .sdkHttpResponse().statusCode();\n    } catch (S3Exception e) {\n        guestStatus = e.statusCode();\n    }\n}\nLab.check(guestStatus == 403, \"Expected guest denial, got \" + guestStatus);\n\nvar signed = s3.getObjectAsBytes(request);\nint signedStatus = signed.response().sdkHttpResponse().statusCode();\nLab.check(signedStatus == 200, \"Signed read failed\");\nLab.check(\"Private proof\".equals(signed.asUtf8String()), \"Wrong proof\");\nLab.say(\"Anonymous \" + guestStatus + \" | Signed \" + signedStatus);",
    "kotlin": "val key = \"albums/42/proof.txt\"\nLab.put(s3, bucket, key, \"Private proof\")\nval request = GetObjectRequest.builder().bucket(bucket).key(key).build()\n\nval guestStatus = Lab.anonymous().use { guest ->\n    try {\n        guest.getObjectAsBytes(request).response()\n            .sdkHttpResponse().statusCode()\n    } catch (e: S3Exception) {\n        e.statusCode()\n    }\n}\nLab.check(guestStatus == 403, \"Expected guest denial, got \" + guestStatus)\n\nval signed = s3.getObjectAsBytes(request)\nval signedStatus = signed.response().sdkHttpResponse().statusCode()\nLab.check(signedStatus == 200, \"Signed read failed\")\nLab.check(signed.asUtf8String() == \"Private proof\", \"Wrong proof\")\nLab.say(\"Anonymous \" + guestStatus + \" | Signed \" + signedStatus)"
  },
  {
    "title": "Resume a download after an edit",
    "question": "What happens if the caption changes halfway through a download?",
    "steps": "Read the first three bytes of Sunset using its ETag. Replace the caption with Winter, request the remaining bytes with the original If-Match condition and retry the full read on a conflict.",
    "expected": "First range 206 | Resume 412 | Restart Winter",
    "why": "Without the condition, combining “Sun” from the first revision and “ter” from the second would produce “Sunter”. A 412 tells the client to discard the partial download and start again.",
    "try": "Move the split one byte later. Request bytes 0–3 and then 4–5, and change the first check to expect Suns. The same stale ETag should still block the second request.",
    "java": "String key = \"albums/42/caption.txt\";\nString tag = Lab.put(s3, bucket, key, \"Sunset\").eTag();\nLab.check(tag != null && !tag.isBlank(), \"Missing ETag\");\nvar start = GetObjectRequest.builder().bucket(bucket).key(key)\n    .range(\"bytes=0-2\").ifMatch(tag).build();\nvar first = s3.getObjectAsBytes(start);\nint partial = first.response().sdkHttpResponse().statusCode();\nLab.check(partial == 206 && \"Sun\".equals(first.asUtf8String()), \"Bad range\");\n\nLab.put(s3, bucket, key, \"Winter\");\nvar resume = start.toBuilder().range(\"bytes=3-5\").build();\nint stale;\ntry {\n    stale = s3.getObjectAsBytes(resume).response().sdkHttpResponse().statusCode();\n} catch (S3Exception e) {\n    stale = e.statusCode();\n}\nLab.check(stale == 412, \"Expected precondition failure, got \" + stale);\nString current = Lab.read(s3, bucket, key);\nLab.check(\"Winter\".equals(current), \"Unexpected new caption\");\nLab.say(\"First range \" + partial + \" | Resume \" + stale + \" | Restart \" + current);",
    "kotlin": "val key = \"albums/42/caption.txt\"\nval tag = Lab.put(s3, bucket, key, \"Sunset\").eTag()\nLab.check(!tag.isNullOrBlank(), \"Missing ETag\")\nval start = GetObjectRequest.builder().bucket(bucket).key(key)\n    .range(\"bytes=0-2\").ifMatch(tag).build()\nval first = s3.getObjectAsBytes(start)\nval partial = first.response().sdkHttpResponse().statusCode()\nLab.check(partial == 206 && first.asUtf8String() == \"Sun\", \"Bad range\")\n\nLab.put(s3, bucket, key, \"Winter\")\nval resume = start.toBuilder().range(\"bytes=3-5\").build()\nval stale = try {\n    s3.getObjectAsBytes(resume).response().sdkHttpResponse().statusCode()\n} catch (e: S3Exception) {\n    e.statusCode()\n}\nLab.check(stale == 412, \"Expected precondition failure, got \" + stale)\nval current = Lab.read(s3, bucket, key)\nLab.check(current == \"Winter\", \"Unexpected new caption\")\nLab.say(\"First range \" + partial + \" | Resume \" + stale + \" | Restart \" + current)"
  },
  {
    "title": "Restore a caption without losing the edit",
    "question": "Can you undo a bad edit and still retrieve it later?",
    "steps": "Enable versioning, save two captions under the same key and read the first by version ID. Write its text back to the key and check that the intervening edit is still readable.",
    "expected": "Current = Blue hour | Edit retained | New version created",
    "why": "A read by version ID retrieves old bytes without changing the current version. Writing those bytes again creates a fresh version and keeps the edit history.",
    "try": "Add a third edit just before the restore. Check that the first version ID still retrieves Blue hour and that the restore becomes current.",
    "java": "String key = \"albums/42/caption.txt\";\nvar config = VersioningConfiguration.builder()\n    .status(BucketVersioningStatus.ENABLED).build();\ns3.putBucketVersioning(PutBucketVersioningRequest.builder()\n    .bucket(bucket).versioningConfiguration(config).build());\n\nString original = Lab.put(s3, bucket, key, \"Blue hour\").versionId();\nString edit = Lab.put(s3, bucket, key, \"Wrong caption\").versionId();\nLab.check(original != null && edit != null && !original.equals(edit), \"Check versioning\");\nLab.check(\"Wrong caption\".equals(Lab.read(s3, bucket, key)), \"Edit missing\");\n\nvar old = GetObjectRequest.builder().bucket(bucket).key(key)\n    .versionId(original).build();\nString text = s3.getObjectAsBytes(old).asUtf8String();\nLab.check(\"Blue hour\".equals(text), \"Original missing\");\nString restored = Lab.put(s3, bucket, key, text).versionId();\nLab.check(restored != null && !restored.equals(original) && !restored.equals(edit),\n    \"Expected a new version\");\nvar edited = old.toBuilder().versionId(edit).build();\nLab.check(\"Wrong caption\".equals(s3.getObjectAsBytes(edited).asUtf8String()),\n    \"The edit should still exist\");\nString current = Lab.read(s3, bucket, key);\nLab.check(text.equals(current), \"Restore failed\");\nLab.say(\"Current = \" + current + \" | Edit retained | New version created\");",
    "kotlin": "val key = \"albums/42/caption.txt\"\nval config = VersioningConfiguration.builder()\n    .status(BucketVersioningStatus.ENABLED).build()\ns3.putBucketVersioning(PutBucketVersioningRequest.builder()\n    .bucket(bucket).versioningConfiguration(config).build())\n\nval original = requireNotNull(Lab.put(s3, bucket, key, \"Blue hour\").versionId())\nval edit = requireNotNull(Lab.put(s3, bucket, key, \"Wrong caption\").versionId())\nLab.check(original != edit, \"Check versioning\")\nLab.check(Lab.read(s3, bucket, key) == \"Wrong caption\", \"Edit missing\")\n\nval old = GetObjectRequest.builder().bucket(bucket).key(key)\n    .versionId(original).build()\nval text = s3.getObjectAsBytes(old).asUtf8String()\nLab.check(text == \"Blue hour\", \"Original missing\")\nval restored = requireNotNull(Lab.put(s3, bucket, key, text).versionId())\nLab.check(restored != original && restored != edit, \"Expected a new version\")\nval edited = old.toBuilder().versionId(edit).build()\nLab.check(s3.getObjectAsBytes(edited).asUtf8String() == \"Wrong caption\",\n    \"The edit should still exist\")\nval current = Lab.read(s3, bucket, key)\nLab.check(text == current, \"Restore failed\")\nLab.say(\"Current = \" + current + \" | Edit retained | New version created\")"
  },
  {
    "title": "Time twelve caption reads",
    "question": "How much time does the same set of reads take with one caller and with four workers?",
    "steps": "Upload twelve captions, then read the whole album twice. Compare the two elapsed times in milliseconds and check that every caption matches its original.",
    "expected": "All 12 captions matched in both runs",
    "why": "Concurrent reads can overlap waiting time. On a laptop, thread startup, caching and the order of the runs can outweigh that benefit. Repeat the test before drawing conclusions.",
    "try": "Change workers from 4 to 2, then to 8. Record several runs at each setting and compare the middle times.",
    "java": "int workers = 4;\nvar expected = new ArrayList<String>();\nvar tasks = new ArrayList<java.util.concurrent.Callable<String>>();\nfor (int i = 0; i < 12; i++) {\n    String key = \"albums/42/p\" + i + \"/caption.txt\";\n    String caption = \"Photo \" + i;\n    Lab.put(s3, bucket, key, caption);\n    expected.add(caption);\n    tasks.add(() -> Lab.read(s3, bucket, key));\n}\nvar serial = new ArrayList<String>();\nvar parallel = new ArrayList<String>();\nlong start = System.nanoTime();\nfor (var task : tasks) serial.add(task.call());\nlong serialNs = System.nanoTime() - start;\n\nvar pool = java.util.concurrent.Executors.newFixedThreadPool(workers);\ntry {\n    start = System.nanoTime();\n    for (var result : pool.invokeAll(tasks)) parallel.add(result.get());\n    long parallelNs = System.nanoTime() - start;\n    Lab.check(serial.equals(expected), \"Wrong serial results\");\n    Lab.check(parallel.equals(expected), \"Wrong parallel results\");\n    System.out.println(\"Serial \" + serialNs / 1e6 + \" ms | \"\n        + workers + \" workers \" + parallelNs / 1e6 + \" ms\");\n    Lab.say(\"All 12 captions matched in both runs\");\n} finally {\n    pool.shutdownNow();\n}",
    "kotlin": "val workers = 4\nval expected = mutableListOf<String>()\nval tasks = mutableListOf<java.util.concurrent.Callable<String>>()\nrepeat(12) { i ->\n    val key = \"albums/42/p\" + i + \"/caption.txt\"\n    val caption = \"Photo \" + i\n    Lab.put(s3, bucket, key, caption)\n    expected.add(caption)\n    tasks.add(java.util.concurrent.Callable { Lab.read(s3, bucket, key) })\n}\nval serial = mutableListOf<String>()\nval parallel = mutableListOf<String>()\nvar start = System.nanoTime()\nfor (task in tasks) serial.add(task.call())\nval serialNs = System.nanoTime() - start\n\nval pool = java.util.concurrent.Executors.newFixedThreadPool(workers)\ntry {\n    start = System.nanoTime()\n    for (result in pool.invokeAll(tasks)) parallel.add(result.get())\n    val parallelNs = System.nanoTime() - start\n    Lab.check(serial == expected, \"Wrong serial results\")\n    Lab.check(parallel == expected, \"Wrong parallel results\")\n    println(\"Serial \" + serialNs / 1e6 + \" ms | \"\n        + workers + \" workers \" + parallelNs / 1e6 + \" ms\")\n    Lab.say(\"All 12 captions matched in both runs\")\n} finally {\n    pool.shutdownNow()\n}"
  },
  {
    "title": "Replay a preview notification",
    "question": "What happens if a worker receives the same preview event twice?",
    "steps": "Write a small text file containing the preview key for edit 3. Replay the same create-only request, check for HTTP 412 and read the saved value.",
    "expected": "First write accepted | Replay returned 412 | Preview key matched",
    "why": "A stable key and If-None-Match prevent a duplicate delivery from replacing the first result. A 412 signals a collision. Check the stored value before treating the replay as a success.",
    "try": "Remove the ifNoneMatch condition and rerun. The duplicate-write assertion should now stop the experiment.",
    "java": "String key = \"previews/t7/p84/e3/ready.txt\";\nString preview = \"previews/t7/p84/e3/480.webp\";\nvar create = PutObjectRequest.builder()\n    .bucket(bucket).key(key).contentType(\"text/plain\")\n    .ifNoneMatch(\"*\").build();\n\ns3.putObject(create, RequestBody.fromString(preview, UTF_8));\ntry {\n    s3.putObject(create, RequestBody.fromString(preview, UTF_8));\n    throw new IllegalStateException(\"Duplicate write succeeded\");\n} catch (S3Exception error) {\n    if (error.statusCode() != 412) throw error;\n}\nLab.check(preview.equals(Lab.read(s3, bucket, key)), \"Conflicting preview\");\nLab.say(\"First write accepted | Replay returned 412 | Preview key matched\");",
    "kotlin": "val key = \"previews/t7/p84/e3/ready.txt\"\nval preview = \"previews/t7/p84/e3/480.webp\"\nval create = PutObjectRequest.builder()\n    .bucket(bucket).key(key).contentType(\"text/plain\")\n    .ifNoneMatch(\"*\").build()\n\ns3.putObject(create, RequestBody.fromString(preview, UTF_8))\ntry {\n    s3.putObject(create, RequestBody.fromString(preview, UTF_8))\n    error(\"Duplicate write succeeded\")\n} catch (failure: S3Exception) {\n    if (failure.statusCode() != 412) throw failure\n}\nLab.check(Lab.read(s3, bucket, key) == preview, \"Conflicting preview\")\nLab.say(\"First write accepted | Replay returned 412 | Preview key matched\")"
  },
  {
    "title": "Batch eight gallery events",
    "question": "If the payload stays the same, how many write calls can you save by batching?",
    "steps": "Write eight CSV rows individually and again as a single file. List each prefix, compare object counts and byte totals, then check the full batch contents.",
    "expected": "8 PUT calls vs 1 | 8 objects vs 1 | 56 bytes per layout",
    "why": "The batch saves seven application PUT calls while storing the same number of payload bytes. This counts writes only. A cloud bill also depends on pricing, retries, reads and retention.",
    "try": "Increase the event count from 8 to 16. The individual write count doubles while the batch still needs one PUT.",
    "java": "var events = new ArrayList<String>();\nfor (int i = 0; i < 8; i++) {\n    String row = \"p\" + i + \",480\\n\";\n    Lab.put(s3, bucket, \"loose/\" + i + \".csv\", row);\n    events.add(row);\n}\nString batch = String.join(\"\", events);\nLab.put(s3, bucket, \"batch/views.csv\", batch);\n\nvar loose = s3.listObjectsV2(ListObjectsV2Request.builder()\n    .bucket(bucket).prefix(\"loose/\").build()).contents();\nvar packed = s3.listObjectsV2(ListObjectsV2Request.builder()\n    .bucket(bucket).prefix(\"batch/\").build()).contents();\nLab.check(loose.size() == events.size(), \"Missing event file\");\nLab.check(packed.size() == 1, \"Expected one batch\");\nlong bytes = loose.stream().mapToLong(o -> o.size()).sum();\nLab.check(bytes == batch.getBytes(UTF_8).length, \"Loose size mismatch\");\nLab.check(packed.get(0).size() == bytes, \"Batch size mismatch\");\nLab.check(batch.equals(Lab.read(s3, bucket, \"batch/views.csv\")), \"Bad CSV\");\nLab.say(events.size() + \" PUT calls vs 1 | \" + loose.size()\n    + \" objects vs 1 | \" + bytes + \" bytes per layout\");",
    "kotlin": "val events = mutableListOf<String>()\nrepeat(8) { i ->\n    val row = \"p\" + i + \",480\\n\"\n    Lab.put(s3, bucket, \"loose/\" + i + \".csv\", row)\n    events.add(row)\n}\nval batch = events.joinToString(\"\")\nLab.put(s3, bucket, \"batch/views.csv\", batch)\n\nval loose = s3.listObjectsV2(ListObjectsV2Request.builder()\n    .bucket(bucket).prefix(\"loose/\").build()).contents()\nval packed = s3.listObjectsV2(ListObjectsV2Request.builder()\n    .bucket(bucket).prefix(\"batch/\").build()).contents()\nLab.check(loose.size == events.size, \"Missing event file\")\nLab.check(packed.size == 1, \"Expected one batch\")\nval bytes = loose.sumOf { it.size().toLong() }\nLab.check(bytes == batch.toByteArray(UTF_8).size.toLong(), \"Loose size mismatch\")\nLab.check(packed.first().size() == bytes, \"Batch size mismatch\")\nLab.check(Lab.read(s3, bucket, \"batch/views.csv\") == batch, \"Bad CSV\")\nLab.say(events.size.toString() + \" PUT calls vs 1 | \" + loose.size\n    + \" objects vs 1 | \" + bytes + \" bytes per layout\")"
  },
  {
    "title": "Rehearse a bucket migration",
    "question": "Will a caption arrive with identical bytes and the same content type?",
    "steps": "Download a caption from the source bucket and write it into a second bucket. Compare the bytes and Content-Type, then read the original again.",
    "expected": "Verified 21 bytes | text/plain | Source intact",
    "why": "Matching bytes alone can hide a change in how a browser handles a file. This rehearsal uses two buckets on one RustFS server. Repeat it against the real destination before switching providers.",
    "try": "Set the destination content type to application/octet-stream. The byte comparison should pass and the type check should fail.",
    "java": "String target = Lab.secondBucket(s3);\nString key = \"albums/42/caption.txt\";\nString caption = \"Sunset over the bay.\\n\";\nLab.put(s3, bucket, key, caption);\n\nvar source = s3.getObjectAsBytes(GetObjectRequest.builder()\n    .bucket(bucket).key(key).build());\nbyte[] bytes = source.asByteArray();\nString type = source.response().contentType();\nLab.check(\"text/plain\".equals(type), \"Unexpected source type\");\n\ns3.putObject(PutObjectRequest.builder()\n    .bucket(target).key(key).contentType(type).build(),\n    RequestBody.fromBytes(bytes));\n\nvar copy = s3.getObjectAsBytes(GetObjectRequest.builder()\n    .bucket(target).key(key).build());\nLab.check(Arrays.equals(bytes, copy.asByteArray()), \"Bytes changed\");\nLab.check(type.equals(copy.response().contentType()), \"Type changed\");\nLab.check(caption.equals(Lab.read(s3, bucket, key)), \"Source changed\");\nLab.say(\"Verified \" + bytes.length + \" bytes | \" + type + \" | Source intact\");",
    "kotlin": "val target = Lab.secondBucket(s3)\nval key = \"albums/42/caption.txt\"\nval caption = \"Sunset over the bay.\\n\"\nLab.put(s3, bucket, key, caption)\n\nval source = s3.getObjectAsBytes(GetObjectRequest.builder()\n    .bucket(bucket).key(key).build())\nval bytes = source.asByteArray()\nval type = source.response().contentType()\nLab.check(type == \"text/plain\", \"Unexpected source type\")\n\ns3.putObject(PutObjectRequest.builder()\n    .bucket(target).key(key).contentType(type).build(),\n    RequestBody.fromBytes(bytes))\n\nval copy = s3.getObjectAsBytes(GetObjectRequest.builder()\n    .bucket(target).key(key).build())\nLab.check(bytes.contentEquals(copy.asByteArray()), \"Bytes changed\")\nLab.check(type == copy.response().contentType(), \"Type changed\")\nLab.check(Lab.read(s3, bucket, key) == caption, \"Source changed\")\nLab.say(\"Verified \" + bytes.size + \" bytes | \" + type + \" | Source intact\")"
  },
  {
    "title": "Diagnose two failed downloads",
    "question": "How can you tell a missing object from an invalid byte range?",
    "steps": "Request a caption before uploading it. Upload the six bytes of “Sunset”, ask for bytes 99–100, then request bytes 3–5 and check that the result is “set”.",
    "expected": "Missing 404 | Past end 416 | Corrected 206",
    "why": "The lab identity can list the bucket, so a missing key returns 404. A 416 points to a bad offset. A 206 confirms a partial response. On a restricted account, missing keys can also yield 403.",
    "try": "Change the corrected range to bytes 0–2 and the expected text to Sun. Confirm that the status stays 206.",
    "java": "String key = \"albums/42/caption.txt\";\nvar get = GetObjectRequest.builder().bucket(bucket).key(key).build();\nint missing;\ntry {\n    missing = s3.getObjectAsBytes(get).response().sdkHttpResponse().statusCode();\n} catch (S3Exception e) {\n    missing = e.statusCode();\n}\nLab.check(missing == 404, \"Expected missing key, got \" + missing);\n\nLab.put(s3, bucket, key, \"Sunset\");\nvar pastEnd = get.toBuilder().range(\"bytes=99-100\").build();\nint invalid;\ntry {\n    invalid = s3.getObjectAsBytes(pastEnd).response().sdkHttpResponse().statusCode();\n} catch (S3Exception e) {\n    invalid = e.statusCode();\n}\nLab.check(invalid == 416, \"Expected invalid range, got \" + invalid);\n\nvar fixed = s3.getObjectAsBytes(get.toBuilder().range(\"bytes=3-5\").build());\nint status = fixed.response().sdkHttpResponse().statusCode();\nLab.check(status == 206 && \"set\".equals(fixed.asUtf8String()), \"Wrong slice\");\nLab.say(\"Missing \" + missing + \" | Past end \" + invalid + \" | Corrected \" + status);",
    "kotlin": "val key = \"albums/42/caption.txt\"\nval get = GetObjectRequest.builder().bucket(bucket).key(key).build()\nval missing = try {\n    s3.getObjectAsBytes(get).response().sdkHttpResponse().statusCode()\n} catch (e: S3Exception) {\n    e.statusCode()\n}\nLab.check(missing == 404, \"Expected missing key, got \" + missing)\n\nLab.put(s3, bucket, key, \"Sunset\")\nval pastEnd = get.toBuilder().range(\"bytes=99-100\").build()\nval invalid = try {\n    s3.getObjectAsBytes(pastEnd).response().sdkHttpResponse().statusCode()\n} catch (e: S3Exception) {\n    e.statusCode()\n}\nLab.check(invalid == 416, \"Expected invalid range, got \" + invalid)\n\nval fixed = s3.getObjectAsBytes(get.toBuilder().range(\"bytes=3-5\").build())\nval status = fixed.response().sdkHttpResponse().statusCode()\nLab.check(status == 206 && fixed.asUtf8String() == \"set\", \"Wrong slice\")\nLab.say(\"Missing \" + missing + \" | Past end \" + invalid + \" | Corrected \" + status)"
  }
];

function experimentLink(n) {
  return '#' + n + '-' + (chapters[n - 1].length - 1)
}

function renderExperiment(n) {
  const d = rustfsExperiments[n - 1]
  const chapter = num(n)
  const file = alternatives('src/main/java/Java' + chapter + '.java', 'src/main/kotlin/Kotlin' + chapter + '.kt')
  const more = n === 10
    ? '<p>For a second application, <a href="#10-9-rustfs-write">write Parquet directly to RustFS with DuckDB</a> and query the resulting files.</p>' : ''
  return `<div class="experiment">
    <p class="experiment-question"><strong>${d.question}</strong></p>
    <p>${d.steps}</p>
    <div class="lab runner">
      <div class="lab-heading">
        <strong>Run on local RustFS</strong>
        <a class="lab-download" href="rustfs-labs.zip" download="rustfs-labs.zip"><svg aria-hidden="true" width="17" height="17" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M10 2v10m-4-4 4 4 4-4M3 13v4h14v-4"/></svg>Download all 13 labs</a>
      </div>
      <p class="lab-context">Extract <code>rustfs-labs.zip</code> once. Open a terminal in the <code>rustfs-labs</code> folder beside <code>lab.sh</code>. Use the Java or Kotlin switch at the top of this page to change the command.</p>
      <details class="runner-setup"><summary>First run and prerequisites</summary>
        <p>Use Bash on macOS, Linux or WSL with OpenSSL, a full JDK 17 or 21 (including <code>javac</code>) and <a href="https://gradle.org/releases/">Gradle 8.14.3</a> on your PATH. The first run downloads build dependencies.</p>
        <p>For Docker, start a local Docker engine. The script pulls <code>rustfs/rustfs:1.1.0</code> on first use. For native mode, install the <a href="https://github.com/rustfs/rustfs/releases/tag/1.1.0">RustFS 1.1.0 binary</a> as <code>rustfs</code> on your PATH. Leave port 9000 free in either mode.</p>
        <p>The launcher starts its own server at <code>127.0.0.1:9000</code> with temporary credentials. It stops the server and removes the lab data on exit. No AWS account or CLI setup is needed.</p>
      </details>
      <div class="runner-options">
        <div class="provider-picker" role="group" aria-label="RustFS runtime">
          <button type="button" data-runtime="docker">Docker</button>
          <button type="button" data-runtime="native">Native RustFS</button>
        </div>
        <div class="provider-picker" role="group" aria-label="Experiments to run">
          <button type="button" data-run-count="one">Chapter ${chapter}</button>
          <button type="button" data-run-count="all">All 13</button>
        </div>
      </div>
      <div id="lab-launch" aria-live="polite"></div>
      <p id="lab-check" class="lab-context"></p>
    </div>
    <h3>Check the result</h3>
    <pre tabindex="0" aria-label="Expected output for Chapter ${chapter}" class="lab-expected"><code>${d.expected}
PASS ${chapter}</code></pre>
    ${n === 9 ? '<p>The program also prints your two elapsed times. Either run can finish first.</p>' : ''}
    <p>${d.why}</p>
    <details class="lab-source"><summary>Read the ${alternatives('Java', 'Kotlin')} experiment</summary>
      <p>The chapter’s <code>run</code> method receives a client and a fresh bucket. <code>Lab.java</code> handles the connection and shared helpers.</p>
      ${jvmSnippet('Chapter ' + chapter + ' · run', d.java, d.kotlin)}
    </details>
    <h3>Try a change</h3>
    <p>In <code>${file}</code>, try the following change and rerun the chapter.</p>
    <p>${d.try}</p>
    ${more}
    ${n < 13 ? `<a class="next-experiment" href="${experimentLink(n+1)}">Next experiment · ${rustfsExperiments[n].title} →</a>` : '<a class="next-experiment" href="#1-6">Back to the first experiment ↑</a>'}
  </div>`
}

function setupExperiment(n) {
  const lab = document.querySelector('.runner')
  let runtime = 'docker'
  try { if (localStorage.getItem('s3-guide-runtime') === 'native') runtime = 'native' } catch {}
  let count = 'one'
  function showCommand() {
    for (const b of lab.querySelectorAll('[data-runtime]'))
      b.setAttribute('aria-pressed', String(b.dataset.runtime === runtime))
    for (const b of lab.querySelectorAll('[data-run-count]'))
      b.setAttribute('aria-pressed', String(b.dataset.runCount === count))
    const command = 'bash lab.sh' + (runtime === 'native' ? ' --native' : '')
    const target = count === 'all' ? 'all' : String(n)
    lab.querySelector('#lab-launch').innerHTML = jvmSnippet('Bash', command + ' ' + target, command + ' --kotlin ' + target)
    const success = count === 'all' ? '13 experiments passed' : 'PASS ' + num(n)
    lab.querySelector('#lab-check').innerHTML = 'Look for <code>' + success + '</code> in the terminal. The runner stops at the first failed check.'
  }
  for (const b of lab.querySelectorAll('[data-runtime]')) b.onclick = () => {
    runtime = b.dataset.runtime
    try { localStorage.setItem('s3-guide-runtime', runtime) } catch {}
    showCommand()
  }
  for (const b of lab.querySelectorAll('[data-run-count]')) b.onclick = () => {
    count = b.dataset.runCount
    showCommand()
  }
  showCommand()
}
