"""Store ordered planner contents and generation inputs in child relations."""

from alembic import op

revision = "0006"
down_revision = "0005"


def upgrade():
    op.execute("LOCK TABLE planner, generation IN ACCESS EXCLUSIVE MODE")
    op.execute("""CREATE TABLE planrow (
        id varchar PRIMARY KEY, planner_id varchar NOT NULL REFERENCES planner ON DELETE CASCADE,
        slot integer NOT NULL CHECK (slot BETWEEN 0 AND 2), title varchar NOT NULL,
        description varchar NOT NULL, resources integer, appeal integer, confidence integer,
        coherence integer, has_questions boolean NOT NULL, has_ink boolean NOT NULL,
        has_anchors boolean NOT NULL, UNIQUE (planner_id, slot))""")
    op.execute("""CREATE TABLE planpiece (
        plan_id varchar REFERENCES planrow ON DELETE CASCADE, id varchar, position integer NOT NULL,
        title varchar NOT NULL, description varchar NOT NULL, category varchar NOT NULL,
        start integer NOT NULL, duration integer NOT NULL,
        PRIMARY KEY (plan_id, id), UNIQUE (plan_id, position))""")
    op.execute("""CREATE TABLE planquestion (
        plan_id varchar REFERENCES planrow ON DELETE CASCADE, position integer,
        text varchar NOT NULL, PRIMARY KEY (plan_id, position))""")
    op.execute("""CREATE TABLE stroke (
        id varchar PRIMARY KEY, plan_id varchar NOT NULL REFERENCES planrow ON DELETE CASCADE,
        erased boolean NOT NULL, position integer NOT NULL, block varchar, top double precision,
        piece_edge varchar, piece_id varchar, piece_field varchar,
        UNIQUE (plan_id, erased, position))""")
    op.execute("""CREATE TABLE strokepoint (
        stroke_id varchar REFERENCES stroke ON DELETE CASCADE, position integer,
        x double precision NOT NULL, y double precision NOT NULL,
        pressure double precision NOT NULL,
        PRIMARY KEY (stroke_id, position))""")
    op.execute("""CREATE TEMP TABLE source_plan ON COMMIT DROP AS
        SELECT gen_random_uuid()::text id, p.id planner_id, n-1 slot, v
        FROM planner p, jsonb_array_elements(p.plans) WITH ORDINALITY a(v,n)""")
    op.execute("""ALTER TABLE source_plan ADD CHECK (v->>'kind' IS NOT DISTINCT FROM
        (ARRAY['현재 방향을 발전시키는 계획','다른 방향을 탐색하는 계획',
               '원하는 삶에서 출발하는 계획'])[slot+1])""")
    op.execute("""INSERT INTO planrow SELECT id, planner_id, slot, v->>'title', v->>'description',
        (v#>>'{scores,resources}')::int, (v#>>'{scores,appeal}')::int,
        (v#>>'{scores,confidence}')::int, (v#>>'{scores,coherence}')::int,
        v->>'questions' IS NOT NULL, v->>'ink' IS NOT NULL, v#>>'{ink,anchors}' IS NOT NULL
        FROM source_plan""")
    op.execute("""INSERT INTO planpiece SELECT p.id, s->>'id', n-1, s->>'title',
        coalesce(s->>'description',''), s->>'category', (s->>'start')::int, (s->>'duration')::int
        FROM source_plan p, jsonb_array_elements(v->'pieces') WITH ORDINALITY a(s,n)""")
    op.execute("""INSERT INTO planquestion SELECT p.id, n-1, q FROM source_plan p,
        jsonb_array_elements_text(nullif(v->'questions','null')) WITH ORDINALITY a(q,n)""")
    op.execute("""CREATE TEMP TABLE source_stroke ON COMMIT DROP AS
        SELECT gen_random_uuid()::text id, p.id plan_id, erased, n-1 position,
            CASE WHEN erased THEN s->>'block' ELSE anchor->>'block' END block,
            (anchor->>'top')::float8 top, CASE WHEN erased THEN s->'path' ELSE s END path
        FROM source_plan p, (VALUES (false,'strokes'),(true,'erased_draft')) k(erased,key),
        jsonb_array_elements(v->'ink'->key) WITH ORDINALITY a(s,n),
        LATERAL (SELECT CASE WHEN NOT erased THEN v#>'{ink,anchors}'->(n-1)::int END anchor) b""")
    op.execute("""INSERT INTO stroke SELECT id, plan_id, erased, position,
        CASE WHEN parts IS NULL THEN block END, top, parts[1], parts[2], parts[3]
        FROM source_stroke, LATERAL (
          SELECT regexp_match(block, '^piece:([^:]+):(.+):([^:]+)$') parts) parsed""")
    op.execute("""INSERT INTO strokepoint SELECT id, n-1, (pt->>'x')::float8,
        (pt->>'y')::float8, (pt->>'pressure')::float8 FROM source_stroke,
        jsonb_array_elements(path) WITH ORDINALITY a(pt,n)""")
    op.execute("""DO $$ DECLARE bad varchar; BEGIN
        SELECT id INTO bad FROM generation WHERE jsonb_typeof(payload) <> 'object'
           OR payload - ARRAY['interview_id','summary','answers','recording_id'] <> '{}'::jsonb
           OR EXISTS (SELECT 1 FROM jsonb_array_elements(payload->'answers') a
                      WHERE a - ARRAY['question','answer','recording_id'] <> '{}'::jsonb) LIMIT 1;
        IF FOUND THEN RAISE EXCEPTION 'Unmapped generation payload: %', bad; END IF;
        END $$""")
    op.execute("""ALTER TABLE generation ADD COLUMN interview_id varchar,
        ADD COLUMN summary varchar,
        ADD COLUMN recording_id varchar REFERENCES recording""")
    op.execute("""UPDATE generation SET interview_id=payload->>'interview_id',
        summary=payload->>'summary', recording_id=payload->>'recording_id'""")
    op.execute("""CREATE TABLE generationanswer (
        generation_id varchar REFERENCES generation ON DELETE CASCADE, position integer,
        recording_id varchar NOT NULL REFERENCES recording, question varchar NOT NULL,
        answer varchar NOT NULL, PRIMARY KEY (generation_id, position))""")
    op.execute("""INSERT INTO generationanswer SELECT id, n-1, a->>'recording_id',
        a->>'question', a->>'answer' FROM generation,
        jsonb_array_elements(payload->'answers') WITH ORDINALITY r(a,n)""")
    op.drop_column("generation", "payload")
    op.drop_column("planner", "plans")


def downgrade():
    op.execute("ALTER TABLE planner ADD COLUMN plans jsonb")
    op.execute("""WITH paths AS (
        SELECT plan_id, erased, position, top, coalesce(block,
            'piece:' || piece_edge || ':' || piece_id || ':' || piece_field) block,
            (SELECT jsonb_agg(to_jsonb(p)-'stroke_id'-'position' ORDER BY p.position)
            FROM strokepoint p WHERE p.stroke_id=s.id) AS path FROM stroke s
    ), contents AS (
        SELECT r.planner_id, r.slot, jsonb_build_object(
            'kind', (ARRAY['현재 방향을 발전시키는 계획','다른 방향을 탐색하는 계획',
                           '원하는 삶에서 출발하는 계획'])[r.slot+1],
            'title',title,'description',description,'scores',jsonb_strip_nulls(jsonb_build_object(
                'resources',resources,'appeal',appeal,'confidence',confidence,'coherence',coherence)),
            'pieces',coalesce((SELECT jsonb_agg(to_jsonb(p)-'plan_id'-'position' ORDER BY position)
                FROM planpiece p WHERE plan_id=r.id),'[]'))
        || CASE WHEN has_questions THEN jsonb_build_object('questions', coalesce((
            SELECT jsonb_agg(text ORDER BY position) FROM planquestion WHERE plan_id=r.id),'[]'))
            ELSE '{}'::jsonb END
        || CASE WHEN has_ink THEN jsonb_build_object('ink',jsonb_build_object(
            'strokes',coalesce((SELECT jsonb_agg(path ORDER BY position) FROM paths
                WHERE plan_id=r.id AND NOT erased),'[]'),
            'erased_draft',coalesce((SELECT jsonb_agg(jsonb_build_object('block',block,'path',path)
                ORDER BY position) FROM paths WHERE plan_id=r.id AND erased),'[]'))
            || CASE WHEN has_anchors THEN jsonb_build_object('anchors', coalesce((SELECT jsonb_agg(
                CASE WHEN block IS NOT NULL THEN jsonb_build_object('block',block,'top',top) END
                ORDER BY position) FROM paths WHERE plan_id=r.id AND NOT erased),'[]'))
                ELSE '{}'::jsonb END) ELSE '{}'::jsonb END AS plan FROM planrow r
    ) UPDATE planner p SET plans=coalesce((SELECT jsonb_agg(plan ORDER BY slot)
        FROM contents WHERE planner_id=p.id),'[]')""")
    op.execute("ALTER TABLE planner ALTER COLUMN plans SET NOT NULL")
    op.execute("ALTER TABLE generation ADD COLUMN payload jsonb")
    op.execute("""UPDATE generation g SET payload=jsonb_strip_nulls(jsonb_build_object(
        'interview_id',interview_id,'summary',summary,'recording_id',recording_id,'answers',(
            SELECT jsonb_agg(to_jsonb(a)-'generation_id'-'position' ORDER BY position)
            FROM generationanswer a WHERE generation_id=g.id)))""")
    op.execute("""ALTER TABLE generation ALTER COLUMN payload SET NOT NULL,
        DROP COLUMN interview_id, DROP COLUMN summary, DROP COLUMN recording_id""")
    for table in (
        "generationanswer",
        "strokepoint",
        "stroke",
        "planquestion",
        "planpiece",
        "planrow",
    ):
        op.drop_table(table)
