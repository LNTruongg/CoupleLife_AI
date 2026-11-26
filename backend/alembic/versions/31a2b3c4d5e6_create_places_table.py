"""create_places_table

Revision ID: 31a2b3c4d5e6
Revises: 026528bdc9bc
Create Date: 2026-11-26 13:08:00.000000

"""
from typing import Sequence, Union
from alembic import op
import sqlalchemy as sa
from sqlalchemy.engine.reflection import Inspector


# revision identifiers, used by Alembic.
revision: str = '31a2b3c4d5e6'
down_revision: Union[str, Sequence[str], None] = '026528bdc9bc'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    """Upgrade schema: Create places table if it does not already exist."""
    conn = op.get_bind()
    inspector = Inspector.from_engine(conn)
    tables = inspector.get_table_names()

    if 'places' not in tables:
        op.create_table(
            'places',
            sa.Column('id', sa.String(length=64), primary_key=True, nullable=False),
            sa.Column('osm_id', sa.BigInteger(), nullable=True),
            sa.Column('osm_type', sa.String(length=16), nullable=True),
            sa.Column('name', sa.String(length=255), nullable=False),
            sa.Column('brand', sa.String(length=128), nullable=True),
            sa.Column('category', sa.String(length=64), nullable=False),
            sa.Column('subcategory', sa.String(length=128), nullable=True),
            sa.Column('description', sa.Text(), nullable=True),
            sa.Column('latitude', sa.Float(), nullable=True),
            sa.Column('longitude', sa.Float(), nullable=True),
            sa.Column('street', sa.String(length=255), nullable=True),
            sa.Column('house_number', sa.String(length=32), nullable=True),
            sa.Column('ward', sa.String(length=128), nullable=True),
            sa.Column('district', sa.String(length=64), nullable=True),
            sa.Column('city', sa.String(length=64), nullable=False, server_default='TP. Hồ Chí Minh'),
            sa.Column('country', sa.String(length=64), nullable=False, server_default='VN'),
            sa.Column('formatted_address', sa.Text(), nullable=True),
            sa.Column('price_min', sa.Float(), nullable=True),
            sa.Column('price_max', sa.Float(), nullable=True),
            sa.Column('currency', sa.String(length=8), nullable=False, server_default='VND'),
            sa.Column('price_level', sa.Integer(), nullable=True),
            sa.Column('price_per_person', sa.Float(), nullable=True),
            sa.Column('price_source', sa.String(length=64), nullable=True),
            sa.Column('price_confidence', sa.Float(), nullable=True),
            sa.Column('price_updated_at', sa.DateTime(), nullable=True),
            sa.Column('rating', sa.Float(), nullable=True),
            sa.Column('review_count', sa.Integer(), nullable=True),
            sa.Column('bayes_rating', sa.Float(), nullable=True),
            sa.Column('community_stars', sa.Float(), nullable=True),
            sa.Column('rating_source', sa.String(length=64), nullable=True),
            sa.Column('rating_updated_at', sa.DateTime(), nullable=True),
            sa.Column('opening_hours', sa.String(length=128), nullable=True),
            sa.Column('opening_hours_raw', sa.Text(), nullable=True),
            sa.Column('phone', sa.String(length=32), nullable=True),
            sa.Column('website', sa.String(length=512), nullable=True),
            sa.Column('email', sa.String(length=128), nullable=True),
            sa.Column('image_url', sa.String(length=512), nullable=True),
            sa.Column('social_links', sa.JSON(), nullable=True),
            sa.Column('food_score', sa.Float(), nullable=True),
            sa.Column('date_score', sa.Float(), nullable=True),
            sa.Column('couple_score', sa.Float(), nullable=True),
            sa.Column('quietness_score', sa.Float(), nullable=True),
            sa.Column('romantic_score', sa.Float(), nullable=True),
            sa.Column('crowdedness_score', sa.Float(), nullable=True),
            sa.Column('privacy_score', sa.Float(), nullable=True),
            sa.Column('scenery_score', sa.Float(), nullable=True),
            sa.Column('comfort_score', sa.Float(), nullable=True),
            sa.Column('atmosphere_metadata', sa.JSON(), nullable=True),
            sa.Column('cuisine', sa.String(length=128), nullable=True),
            sa.Column('indoor', sa.Boolean(), nullable=True),
            sa.Column('outdoor', sa.Boolean(), nullable=True),
            sa.Column('parking', sa.String(length=64), nullable=True),
            sa.Column('air_conditioning', sa.Boolean(), nullable=True),
            sa.Column('wifi', sa.Boolean(), nullable=True),
            sa.Column('live_music', sa.Boolean(), nullable=True),
            sa.Column('pet_friendly', sa.Boolean(), nullable=True),
            sa.Column('accessibility', sa.Boolean(), nullable=True),
            sa.Column('estimated_visit_minutes', sa.Integer(), nullable=True, server_default='90'),
            sa.Column('best_time_to_visit', sa.String(length=64), nullable=True),
            sa.Column('suitable_for_date', sa.Boolean(), nullable=False, server_default='true'),
            sa.Column('tier', sa.String(length=32), nullable=False, server_default='tier_1_ranked'),
            sa.Column('data_status', sa.String(length=32), nullable=False, server_default='ranking_ready'),
            sa.Column('tags', sa.JSON(), nullable=True),
            sa.Column('source_origin', sa.String(length=64), nullable=False, server_default='production_foody'),
            sa.Column('source_license', sa.String(length=64), nullable=False, server_default='Proprietary'),
            sa.Column('source_url', sa.String(length=512), nullable=True),
            sa.Column('created_at', sa.DateTime(), nullable=False, server_default=sa.text('CURRENT_TIMESTAMP')),
            sa.Column('updated_at', sa.DateTime(), nullable=False, server_default=sa.text('CURRENT_TIMESTAMP')),
            sa.Column('raw_tags', sa.JSON(), nullable=True),
        )

        with op.batch_alter_table('places', schema=None) as batch_op:
            batch_op.create_index(batch_op.f('ix_places_id'), ['id'], unique=False)
            batch_op.create_index(batch_op.f('ix_places_osm_id'), ['osm_id'], unique=False)
            batch_op.create_index(batch_op.f('ix_places_name'), ['name'], unique=False)
            batch_op.create_index(batch_op.f('ix_places_brand'), ['brand'], unique=False)
            batch_op.create_index(batch_op.f('ix_places_category'), ['category'], unique=False)
            batch_op.create_index(batch_op.f('ix_places_district'), ['district'], unique=False)
            batch_op.create_index(batch_op.f('ix_places_latitude'), ['latitude'], unique=False)
            batch_op.create_index(batch_op.f('ix_places_longitude'), ['longitude'], unique=False)
            batch_op.create_index(batch_op.f('ix_places_tier'), ['tier'], unique=False)
            batch_op.create_index(batch_op.f('ix_places_data_status'), ['data_status'], unique=False)
            batch_op.create_index('idx_places_coords', ['latitude', 'longitude'], unique=False)
            batch_op.create_index('idx_places_category_district', ['category', 'district'], unique=False)
            batch_op.create_index('idx_places_tier_status', ['tier', 'data_status'], unique=False)


def downgrade() -> None:
    """Downgrade schema."""
    conn = op.get_bind()
    inspector = Inspector.from_engine(conn)
    tables = inspector.get_table_names()

    if 'places' in tables:
        with op.batch_alter_table('places', schema=None) as batch_op:
            batch_op.drop_index('idx_places_tier_status')
            batch_op.drop_index('idx_places_category_district')
            batch_op.drop_index('idx_places_coords')
            batch_op.drop_index(batch_op.f('ix_places_data_status'))
            batch_op.drop_index(batch_op.f('ix_places_tier'))
            batch_op.drop_index(batch_op.f('ix_places_longitude'))
            batch_op.drop_index(batch_op.f('ix_places_latitude'))
            batch_op.drop_index(batch_op.f('ix_places_district'))
            batch_op.drop_index(batch_op.f('ix_places_category'))
            batch_op.drop_index(batch_op.f('ix_places_brand'))
            batch_op.drop_index(batch_op.f('ix_places_name'))
            batch_op.drop_index(batch_op.f('ix_places_osm_id'))
            batch_op.drop_index(batch_op.f('ix_places_id'))

        op.drop_table('places')
