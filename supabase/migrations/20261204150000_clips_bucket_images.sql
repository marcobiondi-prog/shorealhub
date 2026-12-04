-- Le miniature delle clip (JPEG) stanno nello stesso bucket dei video.
update storage.buckets
set allowed_mime_types = array['video/mp4', 'video/quicktime', 'video/webm', 'video/x-matroska', 'image/jpeg']
where id = 'clips';
