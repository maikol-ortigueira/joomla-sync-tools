ALTER TABLE releases
    ADD COLUMN IF NOT EXISTS asset_download_url TEXT;
