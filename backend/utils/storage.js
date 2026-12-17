const { supabase } = require('../config/supabase');
const { v4: uuidv4 } = require('uuid');

async function uploadToSupabase(file, folder = 'complaints') {
  if (!file) return null;

  const extension = file.originalname.split('.').pop().toLowerCase();
  const fileName = `${folder}/${uuidv4()}.${extension}`;

  const { error } = await supabase.storage
    .from('streetiva-uploads')
    .upload(fileName, file.buffer, {
      contentType: file.mimetype,
      upsert: false
    });

  if (error) {
    throw new Error('Photo upload failed: ' + error.message);
  }

  const { data } = supabase.storage
    .from('streetiva-uploads')
    .getPublicUrl(fileName);

  return data.publicUrl;
}

module.exports = { uploadToSupabase };
