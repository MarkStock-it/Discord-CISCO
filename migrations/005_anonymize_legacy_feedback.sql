UPDATE feedback
SET user_id = 'anonymous:legacy'
WHERE anonymous = 1 AND user_id NOT LIKE 'anonymous:%';
