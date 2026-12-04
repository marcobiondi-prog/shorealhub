-- I browser indicano alcuni formati audio con tipi alternativi (per esempio .m4a come audio/x-m4a).
update storage.buckets
set allowed_mime_types = array[
  'video/mp4', 'video/quicktime', 'video/webm', 'video/x-matroska', 'image/jpeg',
  'audio/mpeg', 'audio/mp3', 'audio/mp4', 'audio/x-m4a', 'audio/aac', 'audio/x-aac',
  'audio/wav', 'audio/x-wav', 'audio/wave', 'audio/vnd.wave', 'audio/ogg', 'audio/webm', 'audio/flac', 'audio/x-flac'
]
where id = 'clips';
