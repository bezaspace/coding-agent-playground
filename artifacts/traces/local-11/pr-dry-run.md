# Update label return value to new-11

Updated the label() function in app.js to return "new-11" instead of "old-11".

## Status

```
## agent/f0bb9f33
 M app.js
```

## Diff

```diff
diff --git a/app.js b/app.js
index fbbe4da..714c76d 100644
--- a/app.js
+++ b/app.js
@@ -1,4 +1,4 @@
 export function label() {
-  return "old-11";
+  return "new-11";
 }
 console.log(label());
```

Artifacts directory: .agent/runs/<run_id>