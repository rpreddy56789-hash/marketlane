-- Run once as the database owner in the marketlane database.
-- The runtime role needs write access only to product listings for the admin UI.
GRANT SELECT, INSERT, UPDATE ON public.products TO admin;
