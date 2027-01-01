# Video folder

Videos in this directory are automatically offered first on the matching episode page and play in ReinNime's custom player. Put files on the VPS under `/srv/reinnime-media` using this structure:

```text
/srv/reinnime-media/
  suzume-no-tojimari/
    episode-1/
      720p.mkv
      1080p.mp4
```

Use the anime slug shown in its ReinNime URL (the part after `/anime/`), omitting a source prefix such as `kn--`, and the episode number. Both prefixed and unprefixed folders are accepted. Use names such as `360p.mkv`, `480p.mkv`, `720p.mkv`, or `1080p.mkv`; `.mp4` and `.webm` are also accepted. MKV files are converted to browser-compatible H.264/AAC MP4 on first playback and cached under `.cache`; the original MKV stays in place. Add only the resolutions you have. The player lists those resolutions, starts at 720p when available, and can switch to the other local files. If no local files match an episode, the scraped providers remain available.

The video route supports byte ranges for seeking and streaming large files. On the VPS, the `reinnime` service account needs read access to the files.
