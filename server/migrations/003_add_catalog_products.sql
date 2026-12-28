INSERT INTO products (id, sku, name, category, brand, price_cents, stock_quantity, image_key, rating, review_count, tag) VALUES
('ML-1013','SP-1013','Everyday Resistance Band Set','Sports','Trailmark',1899,42,'photo-1517836357463-d25dfeac3438',4.5,219,'HOME WORKOUT'),
('ML-1014','KT-1014','Acacia Wood Utensil Set, 5 Piece','Kitchen','Tablecraft',2950,33,'photo-1556911220-bff31c812dba',4.6,187,'KITCHEN FAVORITE'),
('ML-1015','BE-1015','Hydrating Daily Moisturizer','Beauty','Kindred Skin',2200,51,'photo-1608248543803-ba4f8c70ae0b',4.7,403,'DAILY ESSENTIAL'),
('ML-1016','FA-1016','Everyday Leather Crossbody Bag','Fashion','Good Things Co.',5400,17,'photo-1548036328-c9fa89d128fa',4.6,266,'NEW ARRIVAL')
ON CONFLICT (id) DO NOTHING;
