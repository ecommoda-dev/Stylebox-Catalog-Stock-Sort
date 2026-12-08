// ══════════════════════════════════════════════════════════════════════
// EcomModa – Catalog Stock Sort
// الإصدار: v1.0.1 — 08-12-2026 (يخدم stylebox-catalog-stock-sort-worker v1.0.0)
// skills: stylebox-mcp-access v1.2.0 · woocommerce-sync-helper v2.3.0 · ecommoda-skill-versioning v1.1.8
//
// ⚠️ للّصق في WPCode كسنيپت **جديد ومنفصل** (نوع PHP · Run Everywhere) باسم:
//    «EcomModa – Catalog Stock Sort» — مش جوه «EcomModa – MCP Abilities» ولا سنيپتات المزامنة.
//    تعطيله لوحده = إيقاف الميزة كلها.
// ⚠️ WPCode بيضيف <?php لوحده — الملف ده **من غير** <?php عن قصد. متلزقش <?php.
// ⚠️ السر: غيّر القيمة الـ placeholder تحت (EC_STOCK_SORT_SECRET) بالسر الحقيقي في WPCode بس.
//    النسخة في الريبو فيها placeholder — **مفيش سر في الريبو**. وهو سر فريد للأداة
//    (مش نفس سر سنيپت المخزون). الخطوات → wordpress/SNIPPET-INSTALL.md
//
// بيعمل إيه:
//   ١) يحسب ويخزّن _ecommoda_total_stock (مجموع مخزون مقاسات المنتج) على كل منتج.
//   ٢) يحدّثه لحظيًا لما مخزون/حالة/وجود مقاس يتغيّر (هوكات WC) + إعادة حساب دورية كل ٦ ساعات.
//   ٣) عمود «Total stock» قابل للترتيب في قايمة المنتجات في wp-admin.
//   ٤) يرتّب منتجات صفحات الكاتيجوري **للزائر** بالمخزون (pre_get_posts) — الترتيب الافتراضي بس،
//      وبس لو المفتاح العام مفتوح والكاتيجوري مش مقفولة. من غير أي تعديل في الثيم.
//   ٥) REST تحت ecommoda/v1/stock-sort/* للـ Worker (هيدر X-EcomModa-Secret).
//
// الإيقاف (Rollback):
//   ١) قفل كاتيجوري من الأداة  ٢) قفل المفتاح العام من الأداة  ٣) تعطيل السنيپت في WPCode.
//   الميتا تفضل ومالهاش ضرر. مفيش أي بيانات بتتمسح.
//
// 🔴 استثناء واعي (م٢): الرقم بيتكتب بـ update_post_meta() مش $product->save() — عشان save() على
//    الأب بيطلّع مزامنة Meta for WooCommerce + هوكات woocommerce_update_product (تكرار لا نهائي)
//    ويغيّر date_modified مع كل تغيير مخزون. ده حقل مشتق خاص بينا على منتج (مش أوردر).
// ══════════════════════════════════════════════════════════════════════

if ( ! defined( 'ECOMMODA_SS_VERSION' ) ) {

	define( 'ECOMMODA_SS_VERSION', '1.0.1' );
	define( 'ECOMMODA_SS_META', '_ecommoda_total_stock' );
	define( 'ECOMMODA_SS_OPTION', 'ecommoda_ss_settings' );
	define( 'ECOMMODA_SS_CRON_HOOK', 'ecommoda_ss_recalc_all' );
	define( 'ECOMMODA_SS_PLACEHOLDER', '__PUT_SECRET_HERE__' );

	// السر — placeholder في الريبو. يتغيّر في WPCode بس (SNIPPET-INSTALL.md).
	if ( ! defined( 'EC_STOCK_SORT_SECRET' ) ) {
		define( 'EC_STOCK_SORT_SECRET', '__PUT_SECRET_HERE__' );
	}

	// ────────────────────────────────────────────────────────────────
	// §SETTINGS — option واحد، static cache (الهوك بيتنادى على كل WP_Query)
	// ────────────────────────────────────────────────────────────────

	/** القيمة الأولية: المفتاح العام مقفول، والكاتيجوريز المقفولة من البداية (م١). */
	function ecommoda_ss_default_settings() {
		return array(
			'version'           => 1,
			'enabled'           => false,
			'disabled_term_ids' => array( 32, 22, 30, 71, 54 ),
			'updated_at'        => '',
			'updated_by'        => '',
		);
	}

	function ecommoda_ss_get_settings( $refresh = false ) {
		static $cache = null;
		if ( null === $cache || $refresh ) {
			$saved = get_option( ECOMMODA_SS_OPTION, null );
			$def   = ecommoda_ss_default_settings();
			if ( ! is_array( $saved ) ) {
				$cache = $def;
			} else {
				$cache = array_merge( $def, $saved );
			}
			$cache['enabled']           = ( true === $cache['enabled'] );
			$cache['disabled_term_ids'] = array_values( array_unique( array_map( 'intval', (array) $cache['disabled_term_ids'] ) ) );
		}
		return $cache;
	}

	function ecommoda_ss_save_settings( array $settings ) {
		update_option( ECOMMODA_SS_OPTION, $settings, true ); // autoload — بيتقرا في كل طلب
		ecommoda_ss_get_settings( true );
	}

	// ────────────────────────────────────────────────────────────────
	// §COMPUTE — الرقم المخزّن (٦.٢) — WC CRUD بس، ممنوع SQL مباشر
	// ────────────────────────────────────────────────────────────────

	/**
	 * إجمالي مخزون منتج (الأب). يرجّع int أو null لو المنتج مش موجود.
	 * variable: مجموع max(0, stock) لكل مقاس publish بيدير مخزونه على مستوى المقاس.
	 *           مقاس manage_stock='parent' يتاخد مخزون الأب مرة واحدة لو الأب بيدير مخزونه.
	 *           مقاس private (مخفي) / غير publish ← مايتحسبش. مخزون سالب ← صفر.
	 * simple/غيره: max(0, stock) لو بيدير مخزونه، غير كده 0.
	 */
	function ecommoda_ss_compute_total( $product_id ) {
		if ( ! function_exists( 'wc_get_product' ) ) {
			return null;
		}
		$product = wc_get_product( (int) $product_id );
		if ( ! $product || $product->is_type( 'variation' ) ) {
			return null;
		}
		if ( ! $product->is_type( 'variable' ) ) {
			return $product->get_manage_stock( 'edit' ) ? max( 0, (int) $product->get_stock_quantity( 'edit' ) ) : 0;
		}
		$total       = 0;
		$uses_parent = false;
		$variations  = wc_get_products(
			array(
				'type'    => 'variation',
				'parent'  => $product->get_id(),
				'status'  => 'publish',
				'limit'   => -1,
				'orderby' => 'ID',
				'order'   => 'ASC',
			)
		);
		foreach ( $variations as $v ) {
			$manage = $v->get_manage_stock( 'edit' ); // true | false | 'parent'
			if ( 'parent' === $manage ) {
				$uses_parent = true;
			} elseif ( true === $manage ) {
				$total += max( 0, (int) $v->get_stock_quantity( 'edit' ) );
			}
		}
		if ( $uses_parent && true === $product->get_manage_stock( 'edit' ) ) {
			$total += max( 0, (int) $product->get_stock_quantity( 'edit' ) ); // مرة واحدة
		}
		return (int) $total;
	}

	/** المخزّن حاليًا: int أو null لو مالوش ميتا. */
	function ecommoda_ss_get_stored( $product_id ) {
		if ( ! metadata_exists( 'post', (int) $product_id, ECOMMODA_SS_META ) ) {
			return null;
		}
		return (int) get_post_meta( (int) $product_id, ECOMMODA_SS_META, true );
	}

	/**
	 * يحسب ويكتب لو القيمة اتغيّرت. update_post_meta (مش add_post_meta) — صف واحد لكل منتج (قاعدة ٧.٣-٦).
	 * يرجّع: 'changed' | 'same' | 'skipped'
	 */
	function ecommoda_ss_recalc_one( $product_id ) {
		$total = ecommoda_ss_compute_total( $product_id );
		if ( null === $total ) {
			return 'skipped';
		}
		$stored = ecommoda_ss_get_stored( $product_id );
		if ( null !== $stored && $stored === $total ) {
			return 'same';
		}
		update_post_meta( (int) $product_id, ECOMMODA_SS_META, $total );
		return 'changed';
	}

	/** كل IDs المنتجات (غير المحذوفة) — للإعادة الكاملة والفحص. */
	function ecommoda_ss_all_product_ids() {
		return array_map(
			'intval',
			get_posts(
				array(
					'post_type'              => 'product',
					'post_status'            => array( 'publish', 'draft', 'pending', 'private', 'future' ),
					'fields'                 => 'ids',
					'posts_per_page'         => -1,
					'orderby'                => 'ID',
					'order'                  => 'ASC',
					'no_found_rows'          => true,
					'update_post_term_cache' => false,
					'update_post_meta_cache' => false,
				)
			)
		);
	}

	// ────────────────────────────────────────────────────────────────
	// §HOOKS — التحديث اللحظي (٦.٣). كل handler جوه try/catch: فشل حسابنا ≠ فشل المزامنة.
	// الهوكات اتأكدت من سورس WooCommerce 11.3.1.
	// ────────────────────────────────────────────────────────────────

	/** مجموعة الآباء اللي محتاجة إعادة حساب — بتتحسب مرة واحدة لكل أب على shutdown (م٤). */
	function ecommoda_ss_queue( $parent_id = null ) {
		static $queue = array();
		static $registered = false;
		if ( null === $parent_id ) {
			$out   = array_keys( $queue );
			$queue = array();
			return $out;
		}
		$parent_id = (int) $parent_id;
		if ( $parent_id > 0 ) {
			$queue[ $parent_id ] = true;
			if ( ! $registered ) {
				$registered = true;
				add_action( 'shutdown', 'ecommoda_ss_flush_queue', 5 );
			}
		}
	}

	function ecommoda_ss_flush_queue() {
		try {
			foreach ( ecommoda_ss_queue( null ) as $pid ) {
				try {
					ecommoda_ss_recalc_one( $pid );
				} catch ( \Throwable $e ) {
					error_log( '[ecommoda_ss] recalc ' . $pid . ' failed: ' . $e->getMessage() );
				}
			}
		} catch ( \Throwable $e ) {
			error_log( '[ecommoda_ss] flush failed: ' . $e->getMessage() );
		}
	}

	/** أي ID (مقاس أو منتج) ← ID المنتج الأب اللي لازم يتحسب. */
	function ecommoda_ss_parent_of( $id ) {
		$id   = (int) $id;
		$type = get_post_type( $id );
		if ( 'product_variation' === $type ) {
			return (int) wp_get_post_parent_id( $id );
		}
		if ( 'product' === $type ) {
			return $id;
		}
		return 0;
	}

	function ecommoda_ss_on_product_object( $product ) {
		try {
			if ( $product && is_callable( array( $product, 'get_parent_id' ) ) && $product->get_parent_id() ) {
				ecommoda_ss_queue( $product->get_parent_id() );
			} elseif ( $product && is_callable( array( $product, 'get_id' ) ) ) {
				ecommoda_ss_queue( $product->get_id() );
			}
		} catch ( \Throwable $e ) {
			error_log( '[ecommoda_ss] hook(object) failed: ' . $e->getMessage() );
		}
	}

	function ecommoda_ss_on_id( $id ) {
		try {
			ecommoda_ss_queue( ecommoda_ss_parent_of( $id ) );
		} catch ( \Throwable $e ) {
			error_log( '[ecommoda_ss] hook(id) failed: ' . $e->getMessage() );
		}
	}

	// تغيّر مخزون مقاس / منتج (CRUD أو أوردر)
	add_action( 'woocommerce_variation_set_stock', 'ecommoda_ss_on_product_object', 20, 1 );
	add_action( 'woocommerce_product_set_stock', 'ecommoda_ss_on_product_object', 20, 1 );
	// تحديث مباشر للمخزون (wc_update_product_stock → SQL) بيطلّع الهوك ده بالـ ID
	add_action( 'woocommerce_updated_product_stock', 'ecommoda_ss_on_id', 20, 1 );
	// حفظ/إنشاء مقاس (حالة · إدارة مخزون) وحفظ/إنشاء منتج (manage_stock على الأب)
	add_action( 'woocommerce_update_product_variation', 'ecommoda_ss_on_id', 20, 1 );
	add_action( 'woocommerce_new_product_variation', 'ecommoda_ss_on_id', 20, 1 );
	add_action( 'woocommerce_update_product', 'ecommoda_ss_on_id', 20, 1 );
	add_action( 'woocommerce_new_product', 'ecommoda_ss_on_id', 20, 1 );
	// سلة / استرجاع / حذف مقاس — الأب بيتحسب على shutdown (بعد ما العملية تخلص)
	add_action( 'woocommerce_trash_product_variation', 'ecommoda_ss_on_id', 20, 1 );
	add_action( 'untrashed_post', 'ecommoda_ss_on_id', 20, 1 );
	add_action( 'woocommerce_before_delete_product_variation', 'ecommoda_ss_on_id', 5, 1 ); // قبل الحذف: الأب لسه معروف
	// تغيّر حالة مقاس (publish ↔ private) من أي مسار
	add_action(
		'transition_post_status',
		function ( $new, $old, $post ) {
			if ( $post && 'product_variation' === $post->post_type && $new !== $old ) {
				ecommoda_ss_on_id( $post->ID );
			}
		},
		20,
		3
	);

	// ────────────────────────────────────────────────────────────────
	// §CRON — إعادة حساب كل ٦ ساعات (م٣)
	// ────────────────────────────────────────────────────────────────

	add_filter(
		'cron_schedules',
		function ( $schedules ) {
			$schedules['ecommoda_ss_six_hours'] = array(
				'interval' => 6 * HOUR_IN_SECONDS,
				'display'  => 'EcomModa Stock Sort — every 6 hours',
			);
			return $schedules;
		}
	);

	function ecommoda_ss_schedule_cron() {
		if ( ! wp_next_scheduled( ECOMMODA_SS_CRON_HOOK ) ) {
			wp_schedule_event( time() + 300, 'ecommoda_ss_six_hours', ECOMMODA_SS_CRON_HOOK );
		}
	}
	// السنيپت مالوش activation hook — بيتسجّل على init (أو فورًا لو init عدّت).
	if ( did_action( 'init' ) ) {
		ecommoda_ss_schedule_cron();
	} else {
		add_action( 'init', 'ecommoda_ss_schedule_cron' );
	}

	/** يعيد حساب دفعة من المنتجات. يرجّع [processed, changed, next_offset, done, total]. */
	function ecommoda_ss_recalc_batch( $offset, $limit ) {
		$ids       = ecommoda_ss_all_product_ids();
		$total     = count( $ids );
		$slice     = array_slice( $ids, max( 0, (int) $offset ), max( 1, (int) $limit ) );
		$processed = 0;
		$changed   = 0;
		foreach ( $slice as $pid ) {
			try {
				$r = ecommoda_ss_recalc_one( $pid );
				if ( 'skipped' !== $r ) {
					$processed++;
				}
				if ( 'changed' === $r ) {
					$changed++;
				}
			} catch ( \Throwable $e ) {
				error_log( '[ecommoda_ss] batch recalc ' . $pid . ' failed: ' . $e->getMessage() );
			}
		}
		$next = (int) $offset + count( $slice );
		return array(
			'processed'   => $processed,
			'changed'     => $changed,
			'next_offset' => $next,
			'done'        => $next >= $total,
			'total'       => $total,
		);
	}

	function ecommoda_ss_note_full_recalc( $processed, $changed, $source ) {
		update_option(
			'ecommoda_ss_last_full_recalc',
			array(
				'at'        => gmdate( 'Y-m-d\TH:i:s\Z' ),
				'processed' => (int) $processed,
				'changed'   => (int) $changed,
				'source'    => $source,
			),
			false
		);
	}

	add_action(
		ECOMMODA_SS_CRON_HOOK,
		function () {
			try {
				@set_time_limit( 120 ); // phpcs:ignore
				$offset = 0;
				$sum_p  = 0;
				$sum_c  = 0;
				do {
					$r      = ecommoda_ss_recalc_batch( $offset, 100 );
					$offset = $r['next_offset'];
					$sum_p += $r['processed'];
					$sum_c += $r['changed'];
				} while ( ! $r['done'] );
				ecommoda_ss_note_full_recalc( $sum_p, $sum_c, 'cron' );
			} catch ( \Throwable $e ) {
				error_log( '[ecommoda_ss] cron failed: ' . $e->getMessage() );
			}
		}
	);

	// ────────────────────────────────────────────────────────────────
	// §ORDER — دالة بناء الترتيب (مصدر واحد) — بيستخدمها pre_get_posts + عمود الأدمن + endpoint المعاينة
	// ────────────────────────────────────────────────────────────────

	/**
	 * يرجّع [ 'meta_query' => …, 'orderby' => … ].
	 * المنتج اللي مالوش الميتا يفضل ظاهر (ق٩): مجموعة OR بين EXISTS و NOT EXISTS، والترتيب بالعبارة المسمّاة.
	 * الـ meta_query الموجود (فلاتر العميل) بيتدمج كعنصر جوه بعلاقة AND — مش بيتستبدل.
	 */
	function ecommoda_ss_build_order( $existing_meta_query, $direction = 'DESC' ) {
		$direction = ( 'ASC' === strtoupper( (string) $direction ) ) ? 'ASC' : 'DESC';
		$group     = array(
			'relation'            => 'OR',
			'ecommoda_ss_has'     => array(
				'key'     => ECOMMODA_SS_META,
				'type'    => 'NUMERIC',
				'compare' => 'EXISTS',
			),
			'ecommoda_ss_missing' => array(
				'key'     => ECOMMODA_SS_META,
				'compare' => 'NOT EXISTS',
			),
		);

		$has_existing = is_array( $existing_meta_query ) && count( array_diff_key( $existing_meta_query, array( 'relation' => true ) ) ) > 0;
		if ( $has_existing ) {
			$meta_query = array(
				'relation' => 'AND',
				$existing_meta_query,
				$group,
			);
		} else {
			$meta_query = array( $group );
		}

		return array(
			'meta_query' => $meta_query,
			'orderby'    => array(
				'ecommoda_ss_has' => $direction,
				'date'            => 'DESC',
				'ID'              => 'DESC',
			),
		);
	}

	// ────────────────────────────────────────────────────────────────
	// §FRONT — pre_get_posts للزوار (القسم ٧) — كل الشروط لازم تتحقق، غير كده return فورًا.
	// ────────────────────────────────────────────────────────────────

	/** البصمة: حالة featured في ودجت الثيم (class-ecommoda-product-archive-widget.php سطر ~452). */
	function ecommoda_ss_fingerprint() {
		return array(
			'menu_order' => 'ASC',
			'title'      => 'ASC',
			'ID'         => 'ASC',
		);
	}

	/** رقم الكاتيجوري من سياق الصفحة (مش من tax_query). 0 لو مش سياق كاتيجوري. */
	function ecommoda_ss_context_term_id() {
		if ( wp_doing_ajax() ) {
			if ( empty( $_POST['context'] ) || ! is_string( $_POST['context'] ) ) { // phpcs:ignore WordPress.Security.NonceVerification
				return 0;
			}
			$ctx = json_decode( wp_unslash( $_POST['context'] ), true ); // phpcs:ignore WordPress.Security.NonceVerification
			if ( ! is_array( $ctx ) || ( $ctx['type'] ?? '' ) !== 'category' || ! isset( $ctx['term_id'] ) || ! is_numeric( $ctx['term_id'] ) ) {
				return 0;
			}
			$tid = (int) $ctx['term_id'];
			return ( $tid > 0 && term_exists( $tid, 'product_cat' ) ) ? $tid : 0;
		}
		if ( function_exists( 'is_product_category' ) && is_product_category() ) {
			return (int) get_queried_object_id();
		}
		return 0;
	}

	/** tax_query فيه بند product_cat · term_id · terms = [الكاتيجوري] بالظبط. */
	function ecommoda_ss_tax_query_has_term( $tax_query, $term_id ) {
		if ( ! is_array( $tax_query ) ) {
			return false;
		}
		foreach ( $tax_query as $clause ) {
			if ( ! is_array( $clause ) ) {
				continue;
			}
			if ( isset( $clause['taxonomy'] ) ) {
				if ( 'product_cat' === $clause['taxonomy'] && 'term_id' === ( $clause['field'] ?? 'term_id' ) ) {
					$terms = array_map( 'intval', (array) ( $clause['terms'] ?? array() ) );
					if ( array( (int) $term_id ) === $terms ) {
						return true;
					}
				}
			} elseif ( ecommoda_ss_tax_query_has_term( $clause, $term_id ) ) {
				return true;
			}
		}
		return false;
	}

	function ecommoda_ss_pre_get_posts( $q ) {
		try {
			// ١ — المفتاح العام
			$settings = ecommoda_ss_get_settings();
			if ( true !== $settings['enabled'] ) {
				return;
			}
			// ٢ — الاستعلام الرئيسي مش هو اللي بيرسم الشبكة
			if ( $q->is_main_query() ) {
				return;
			}
			// ٣ — أدمن مستبعد، إلا AJAX الودجت (admin-ajax.php بيرجّع is_admin() = true)
			if ( is_admin() ) {
				$act = isset( $_REQUEST['action'] ) ? sanitize_key( wp_unslash( $_REQUEST['action'] ) ) : ''; // phpcs:ignore WordPress.Security.NonceVerification
				if ( ! ( wp_doing_ajax() && 'ecommoda_product_archive' === $act ) ) {
					return;
				}
			}
			// ٤
			if ( 'product' !== $q->get( 'post_type' ) ) {
				return;
			}
			// ٥ — البصمة: مقارنة تامة
			if ( $q->get( 'orderby' ) !== ecommoda_ss_fingerprint() ) {
				return;
			}
			// ٦ — استبعاد ids_only
			if ( 'ids' === $q->get( 'fields' ) ) {
				return;
			}
			// ٧ — الكاتيجوري من سياق الصفحة
			$term_id = ecommoda_ss_context_term_id();
			if ( $term_id <= 0 ) {
				return;
			}
			// ٨ — الاستعلام ده بتاع نفس الكاتيجوري
			if ( ! ecommoda_ss_tax_query_has_term( $q->get( 'tax_query' ), $term_id ) ) {
				return;
			}
			// ٩ — الكاتيجوري مش مقفولة
			if ( in_array( $term_id, $settings['disabled_term_ids'], true ) ) {
				return;
			}

			$existing = $q->get( 'meta_query' );
			$o        = ecommoda_ss_build_order( is_array( $existing ) ? $existing : array() );
			$q->set( 'meta_query', $o['meta_query'] );
			$q->set( 'orderby', $o['orderby'] );

			// ٧.٣-٨ علامة حياة — مرة في الساعة بحد أقصى
			$last = (int) get_option( 'ecommoda_ss_last_hook_hit', 0 );
			if ( time() - $last > HOUR_IN_SECONDS ) {
				update_option( 'ecommoda_ss_last_hook_hit', time(), false );
			}
		} catch ( \Throwable $e ) {
			error_log( '[ecommoda_ss] pre_get_posts failed: ' . $e->getMessage() );
		}
	}
	add_action( 'pre_get_posts', 'ecommoda_ss_pre_get_posts', 20 );

	// ────────────────────────────────────────────────────────────────
	// §ADMIN — عمود «Total stock» قابل للترتيب (ق١٠) — بيظهر للإدارة بس
	// ────────────────────────────────────────────────────────────────

	add_filter(
		'manage_edit-product_columns',
		function ( $cols ) {
			if ( ! current_user_can( 'edit_products' ) ) {
				return $cols;
			}
			$out = array();
			foreach ( $cols as $k => $v ) {
				$out[ $k ] = $v;
				if ( 'is_in_stock' === $k ) {
					$out['ecommoda_total_stock'] = 'Total stock';
				}
			}
			if ( ! isset( $out['ecommoda_total_stock'] ) ) {
				$out['ecommoda_total_stock'] = 'Total stock';
			}
			return $out;
		},
		20
	);

	add_action(
		'manage_product_posts_custom_column',
		function ( $column, $post_id ) {
			if ( 'ecommoda_total_stock' !== $column || ! current_user_can( 'edit_products' ) ) {
				return;
			}
			$stored = ecommoda_ss_get_stored( $post_id );
			echo null === $stored ? '—' : esc_html( number_format_i18n( $stored ) );
		},
		10,
		2
	);

	add_filter(
		'manage_edit-product_sortable_columns',
		function ( $cols ) {
			$cols['ecommoda_total_stock'] = 'ecommoda_total_stock';
			return $cols;
		}
	);

	// عرض ثابت للعمود — من غيره الجدول (table-layout: fixed) بيضغطه لصفر ويركب فوق عمود Price
	add_action(
		'admin_head-edit.php',
		function () {
			$screen = function_exists( 'get_current_screen' ) ? get_current_screen() : null;
			if ( $screen && 'edit-product' === $screen->id ) {
				echo '<style>.wp-list-table th.column-ecommoda_total_stock,.wp-list-table td.column-ecommoda_total_stock{width:96px;min-width:96px;}</style>';
			}
		}
	);

	add_action(
		'pre_get_posts',
		function ( $q ) {
			try {
				if ( ! is_admin() || ! $q->is_main_query() || 'product' !== $q->get( 'post_type' ) ) {
					return;
				}
				if ( 'ecommoda_total_stock' !== $q->get( 'orderby' ) ) {
					return;
				}
				$dir      = ( 'asc' === strtolower( (string) $q->get( 'order' ) ) ) ? 'ASC' : 'DESC';
				$existing = $q->get( 'meta_query' );
				$o        = ecommoda_ss_build_order( is_array( $existing ) ? $existing : array(), $dir );
				$q->set( 'meta_query', $o['meta_query'] );
				$q->set( 'orderby', $o['orderby'] ); // NOT EXISTS: مفيش منتج يختفي من القايمة
			} catch ( \Throwable $e ) {
				error_log( '[ecommoda_ss] admin sort failed: ' . $e->getMessage() );
			}
		},
		20
	);

	// ────────────────────────────────────────────────────────────────
	// §REST — ecommoda/v1/stock-sort/* — للـ Worker بس (X-EcomModa-Secret · hash_equals · fail closed)
	// ────────────────────────────────────────────────────────────────

	function ecommoda_ss_rest_resp( array $data, $status = 200 ) {
		return new WP_REST_Response( $data, $status );
	}

	function ecommoda_ss_rest_err( $code, $message, $status = 400, array $extra = array() ) {
		return new WP_REST_Response( array_merge( array( 'ok' => false, 'code' => $code, 'error' => $message ), $extra ), $status );
	}

	function ecommoda_ss_permission( WP_REST_Request $req ) {
		$secret = (string) EC_STOCK_SORT_SECRET;
		if ( '' === $secret || ECOMMODA_SS_PLACEHOLDER === $secret ) {
			// fail closed — 503 برسالة واضحة (السر لسه ما اتضبطش)
			return new WP_Error( 'ec_secret_not_configured', 'EC_STOCK_SORT_SECRET لسه placeholder — اضبطه في سنيپت WPCode (SNIPPET-INSTALL.md)', array( 'status' => 503 ) );
		}
		if ( ! hash_equals( $secret, (string) $req->get_header( 'X-EcomModa-Secret' ) ) ) {
			return new WP_Error( 'ec_unauthorized', 'Unauthorized', array( 'status' => 401 ) );
		}
		return true;
	}

	/** منتج منشور ومرئي في الكتالوج؟ (نفس منطق الودجت: exclude-from-catalog + is_visible) */
	function ecommoda_ss_visibility_tax_query() {
		return array(
			'taxonomy' => 'product_visibility',
			'field'    => 'name',
			'terms'    => array( 'exclude-from-catalog' ),
			'operator' => 'NOT IN',
		);
	}

	function ecommoda_ss_term_product_ids( $term_id ) {
		return array_map(
			'intval',
			get_posts(
				array(
					'post_type'              => 'product',
					'post_status'            => 'publish',
					'fields'                 => 'ids',
					'posts_per_page'         => -1,
					'no_found_rows'          => true,
					'update_post_meta_cache' => false,
					'tax_query'              => array(
						'relation' => 'AND',
						array(
							'taxonomy'         => 'product_cat',
							'field'            => 'term_id',
							'terms'            => array( (int) $term_id ),
							'include_children' => true,
						),
						ecommoda_ss_visibility_tax_query(),
					),
				)
			)
		);
	}

	/** مسح كامل للفروقات من غير كتابة. */
	function ecommoda_ss_scan_drift() {
		$ids     = ecommoda_ss_all_product_ids();
		$drift   = array();
		$missing = 0;
		foreach ( $ids as $pid ) {
			$computed = ecommoda_ss_compute_total( $pid );
			if ( null === $computed ) {
				continue;
			}
			$stored = ecommoda_ss_get_stored( $pid );
			if ( null === $stored ) {
				$missing++;
				continue;
			}
			if ( $stored !== $computed ) {
				$drift[] = array( 'id' => $pid, 'name' => get_the_title( $pid ), 'stored' => $stored, 'computed' => $computed );
			}
		}
		return array( 'total' => count( $ids ), 'missing' => $missing, 'drift' => $drift );
	}

	/** منشور بلا رقم (للحارس بتاع فتح المفتاح العام). */
	function ecommoda_ss_published_missing_count() {
		$n   = 0;
		$ids = get_posts(
			array(
				'post_type'      => 'product',
				'post_status'    => 'publish',
				'fields'         => 'ids',
				'posts_per_page' => -1,
				'no_found_rows'  => true,
			)
		);
		foreach ( $ids as $pid ) {
			if ( ! metadata_exists( 'post', (int) $pid, ECOMMODA_SS_META ) ) {
				$n++;
			}
		}
		return $n;
	}

	function ecommoda_ss_iso( $ts ) {
		return $ts ? gmdate( 'Y-m-d\TH:i:s\Z', (int) $ts ) : null;
	}

	add_action(
		'rest_api_init',
		function () {
			$ns   = 'ecommoda/v1';
			$base = '/stock-sort';
			$perm = 'ecommoda_ss_permission';

			// ── GET /overview ───────────────────────────────────────────
			register_rest_route(
				$ns,
				$base . '/overview',
				array(
					'methods'             => 'GET',
					'permission_callback' => $perm,
					'callback'            => function ( WP_REST_Request $req ) {
						try {
							$settings = ecommoda_ss_get_settings();
							$last     = get_option( 'ecommoda_ss_last_full_recalc', null );
							$head     = array(
								'ok'               => true,
								'global_enabled'   => $settings['enabled'],
								'snippet_version'  => ECOMMODA_SS_VERSION,
								'last_full_recalc' => is_array( $last ) ? $last : null,
								'next_cron'        => ecommoda_ss_iso( wp_next_scheduled( ECOMMODA_SS_CRON_HOOK ) ),
								'cron_disabled'    => ( defined( 'DISABLE_WP_CRON' ) && DISABLE_WP_CRON ),
								'last_hook_hit'    => ecommoda_ss_iso( (int) get_option( 'ecommoda_ss_last_hook_hit', 0 ) ),
								'updated_at'       => $settings['updated_at'],
								'updated_by'       => $settings['updated_by'],
							);
							// light=1 → نداء خفيف للفحص الذاتي (diag): من غير استعلامات الكاتيجوريز
							if ( '1' === (string) $req->get_param( 'light' ) ) {
								return ecommoda_ss_rest_resp( $head );
							}
							// خريطة منشور + مرئي: id → [stored|null, name]
							$vis = get_posts(
								array(
									'post_type'      => 'product',
									'post_status'    => 'publish',
									'fields'         => 'ids',
									'posts_per_page' => -1,
									'no_found_rows'  => true,
									'tax_query'      => array( ecommoda_ss_visibility_tax_query() ),
								)
							);
							$map = array();
							foreach ( $vis as $pid ) {
								$map[ (int) $pid ] = array( 'stored' => ecommoda_ss_get_stored( $pid ), 'name' => html_entity_decode( get_the_title( $pid ), ENT_QUOTES, 'UTF-8' ) );
							}
							$terms = get_terms( array( 'taxonomy' => 'product_cat', 'hide_empty' => false ) );
							$cats  = array();
							if ( ! is_wp_error( $terms ) ) {
								foreach ( $terms as $t ) {
									$ids   = ecommoda_ss_term_product_ids( $t->term_id );
									$zero  = 0;
									$miss  = 0;
									$items = array();
									foreach ( $ids as $pid ) {
										if ( ! isset( $map[ $pid ] ) ) {
											continue;
										}
										$s = $map[ $pid ]['stored'];
										if ( null === $s ) {
											$miss++;
										} else {
											if ( 0 === $s ) {
												$zero++;
											}
											$items[] = array( 'id' => $pid, 'name' => $map[ $pid ]['name'], 'stock' => $s );
										}
									}
									usort( $items, function ( $a, $b ) { return $b['stock'] <=> $a['stock']; } );
									$cats[] = array(
										'id'         => (int) $t->term_id,
										'name'       => html_entity_decode( $t->name, ENT_QUOTES, 'UTF-8' ),
										'slug'       => $t->slug,
										'parent'     => (int) $t->parent,
										'count'      => count( $ids ),
										'enabled'    => ! in_array( (int) $t->term_id, $settings['disabled_term_ids'], true ),
										'zero_count' => $zero,
										'missing'    => $miss,
										'top'        => array_slice( $items, 0, 5 ),
									);
								}
							}
							return ecommoda_ss_rest_resp( array_merge( $head, array( 'categories' => $cats ) ) );
						} catch ( \Throwable $e ) {
							return ecommoda_ss_rest_err( 'ec_overview_failed', $e->getMessage(), 500 );
						}
					},
				)
			);

			// ── POST /global ────────────────────────────────────────────
			register_rest_route(
				$ns,
				$base . '/global',
				array(
					'methods'             => 'POST',
					'permission_callback' => $perm,
					'callback'            => function ( WP_REST_Request $req ) {
						try {
							$enabled = $req->get_param( 'enabled' );
							if ( ! is_bool( $enabled ) ) {
								return ecommoda_ss_rest_err( 'ec_bad_request', 'enabled لازم يكون true أو false' );
							}
							$employee = substr( sanitize_text_field( (string) $req->get_param( 'employee' ) ), 0, 60 );
							$settings = ecommoda_ss_get_settings( true );
							$before   = $settings['enabled'];
							if ( $before === $enabled ) {
								return ecommoda_ss_rest_resp( array( 'ok' => true, 'already' => true, 'before' => $before, 'after' => $enabled ) );
							}
							if ( $enabled ) {
								$scan    = ecommoda_ss_scan_drift();
								$missing = ecommoda_ss_published_missing_count();
								if ( count( $scan['drift'] ) > 0 || $missing > 0 ) {
									return ecommoda_ss_rest_err(
										'ec_not_ready',
										'مينفعش يتفتح المفتاح العام — فيه فروقات أو منتجات منشورة بلا رقم',
										409,
										array( 'drift_count' => count( $scan['drift'] ), 'missing_count' => $missing )
									);
								}
							}
							$settings['enabled']    = $enabled;
							$settings['updated_at'] = gmdate( 'Y-m-d\TH:i:s\Z' );
							$settings['updated_by'] = $employee;
							ecommoda_ss_save_settings( $settings );
							return ecommoda_ss_rest_resp( array( 'ok' => true, 'already' => false, 'before' => $before, 'after' => $enabled ) );
						} catch ( \Throwable $e ) {
							return ecommoda_ss_rest_err( 'ec_global_failed', $e->getMessage(), 500 );
						}
					},
				)
			);

			// ── GET /preview?term_id= ───────────────────────────────────
			register_rest_route(
				$ns,
				$base . '/preview',
				array(
					'methods'             => 'GET',
					'permission_callback' => $perm,
					'callback'            => function ( WP_REST_Request $req ) {
						try {
							$term_id = (int) $req->get_param( 'term_id' );
							$term    = $term_id > 0 ? get_term( $term_id, 'product_cat' ) : null;
							if ( ! $term || is_wp_error( $term ) ) {
								return ecommoda_ss_rest_err( 'ec_bad_term', 'term_id مش موجود في product_cat', 400 );
							}
							$limit = 200;
							$o     = ecommoda_ss_build_order( array() ); // نفس منطق الزائر بالحرف
							$query = new WP_Query(
								array(
									'post_type'           => 'product',
									'post_status'         => 'publish',
									'posts_per_page'      => $limit,
									'paged'               => 1,
									'ignore_sticky_posts' => true,
									'tax_query'           => array(
										'relation' => 'AND',
										array(
											'taxonomy'         => 'product_cat',
											'field'            => 'term_id',
											'terms'            => array( $term_id ),
											'include_children' => true,
										),
										ecommoda_ss_visibility_tax_query(),
									),
									'meta_query'          => $o['meta_query'],
									'orderby'             => $o['orderby'],
								)
							);
							$rows   = array();
							$drift  = 0;
							$prev   = null;
							$mono   = true;
							foreach ( $query->posts as $post ) {
								$product = wc_get_product( $post->ID );
								if ( ! $product || ! $product->is_visible() ) {
									continue;
								}
								$stored   = ecommoda_ss_get_stored( $post->ID );
								$computed = ecommoda_ss_compute_total( $post->ID );
								if ( null === $stored || $stored !== $computed ) {
									$drift++;
								}
								$cmp = null === $stored ? -1 : $stored;
								if ( null !== $prev && $cmp > $prev ) {
									$mono = false;
								}
								$prev  = $cmp;
								$sizes = array();
								if ( $product->is_type( 'variable' ) ) {
									foreach ( wc_get_products( array( 'type' => 'variation', 'parent' => $post->ID, 'status' => array( 'publish', 'private' ), 'limit' => -1, 'orderby' => 'ID', 'order' => 'ASC' ) ) as $v ) {
										$label = array();
										foreach ( $v->get_attributes() as $tax => $val ) {
											$tm = taxonomy_exists( $tax ) ? get_term_by( 'slug', $val, $tax ) : null;
											$label[] = $tm ? $tm->name : (string) $val;
										}
										$sizes[] = array(
											'label'   => implode( ' / ', $label ),
											'stock'   => true === $v->get_manage_stock( 'edit' ) ? (int) $v->get_stock_quantity( 'edit' ) : null,
											'counted' => ( 'publish' === $v->get_status() ),
										);
									}
								}
								$rows[] = array(
									'id'       => (int) $post->ID,
									'name'     => html_entity_decode( $product->get_name(), ENT_QUOTES, 'UTF-8' ),
									'url'      => get_permalink( $post->ID ),
									'image'    => wp_get_attachment_image_url( $product->get_image_id(), 'thumbnail' ) ?: null,
									'stored'   => $stored,
									'computed' => $computed,
									'sizes'    => $sizes,
									'date'     => get_post_time( 'Y-m-d\TH:i:s\Z', true, $post->ID ),
								);
							}
							return ecommoda_ss_rest_resp(
								array(
									'ok'           => true,
									'term_id'      => $term_id,
									'term_name'    => html_entity_decode( $term->name, ENT_QUOTES, 'UTF-8' ),
									'enabled'      => ! in_array( $term_id, ecommoda_ss_get_settings()['disabled_term_ids'], true ),
									'global_enabled' => ecommoda_ss_get_settings()['enabled'],
									'total'        => (int) $query->found_posts,
									'truncated'    => $query->found_posts > $limit,
									'is_monotonic' => $mono,
									'drift_count'  => $drift,
									'products'     => $rows,
								)
							);
						} catch ( \Throwable $e ) {
							return ecommoda_ss_rest_err( 'ec_preview_failed', $e->getMessage(), 500 );
						}
					},
				)
			);

			// ── GET /drift ──────────────────────────────────────────────
			register_rest_route(
				$ns,
				$base . '/drift',
				array(
					'methods'             => 'GET',
					'permission_callback' => $perm,
					'callback'            => function () {
						try {
							@set_time_limit( 120 ); // phpcs:ignore
							$scan = ecommoda_ss_scan_drift();
							return ecommoda_ss_rest_resp(
								array(
									'ok'            => true,
									'total'         => $scan['total'],
									'missing_count' => $scan['missing'],
									'drift_count'   => count( $scan['drift'] ),
									'drift'         => array_slice( $scan['drift'], 0, 200 ),
									'published_missing_count' => ecommoda_ss_published_missing_count(),
								)
							);
						} catch ( \Throwable $e ) {
							return ecommoda_ss_rest_err( 'ec_drift_failed', $e->getMessage(), 500 );
						}
					},
				)
			);

			// ── POST /settings ──────────────────────────────────────────
			register_rest_route(
				$ns,
				$base . '/settings',
				array(
					'methods'             => 'POST',
					'permission_callback' => $perm,
					'callback'            => function ( WP_REST_Request $req ) {
						try {
							$term_id = $req->get_param( 'term_id' );
							$enabled = $req->get_param( 'enabled' );
							if ( ! is_numeric( $term_id ) || (int) $term_id <= 0 || ! is_bool( $enabled ) ) {
								return ecommoda_ss_rest_err( 'ec_bad_request', 'term_id (رقم) و enabled (true/false) مطلوبين' );
							}
							$term_id = (int) $term_id;
							$term    = get_term( $term_id, 'product_cat' );
							if ( ! $term || is_wp_error( $term ) ) {
								return ecommoda_ss_rest_err( 'ec_bad_term', 'term_id مش موجود في product_cat', 400 );
							}
							$employee = substr( sanitize_text_field( (string) $req->get_param( 'employee' ) ), 0, 60 );
							$settings = ecommoda_ss_get_settings( true );
							$before   = ! in_array( $term_id, $settings['disabled_term_ids'], true );
							if ( $before === $enabled ) {
								return ecommoda_ss_rest_resp( array( 'ok' => true, 'already' => true, 'term_id' => $term_id, 'slug' => $term->slug, 'before' => $before, 'after' => $enabled ) );
							}
							$list = $settings['disabled_term_ids'];
							if ( $enabled ) {
								$list = array_values( array_diff( $list, array( $term_id ) ) );
							} else {
								$list[] = $term_id;
							}
							$settings['disabled_term_ids'] = array_values( array_unique( $list ) );
							$settings['updated_at']        = gmdate( 'Y-m-d\TH:i:s\Z' );
							$settings['updated_by']        = $employee;
							ecommoda_ss_save_settings( $settings );
							return ecommoda_ss_rest_resp( array( 'ok' => true, 'already' => false, 'term_id' => $term_id, 'slug' => $term->slug, 'before' => $before, 'after' => $enabled ) );
						} catch ( \Throwable $e ) {
							return ecommoda_ss_rest_err( 'ec_settings_failed', $e->getMessage(), 500 );
						}
					},
				)
			);

			// ── POST /recalc ────────────────────────────────────────────
			register_rest_route(
				$ns,
				$base . '/recalc',
				array(
					'methods'             => 'POST',
					'permission_callback' => $perm,
					'callback'            => function ( WP_REST_Request $req ) {
						try {
							$offset = $req->get_param( 'offset' );
							$limit  = $req->get_param( 'limit' );
							$offset = is_numeric( $offset ) ? max( 0, (int) $offset ) : 0;
							$limit  = is_numeric( $limit ) ? min( 100, max( 1, (int) $limit ) ) : 100;
							@set_time_limit( 120 ); // phpcs:ignore
							$r = ecommoda_ss_recalc_batch( $offset, $limit );
							// تجميع لفة كاملة عبر الدفعات
							$run = ( 0 === $offset ) ? array( 'processed' => 0, 'changed' => 0 ) : get_option( 'ecommoda_ss_recalc_run', array( 'processed' => 0, 'changed' => 0 ) );
							$run['processed'] = (int) ( $run['processed'] ?? 0 ) + $r['processed'];
							$run['changed']   = (int) ( $run['changed'] ?? 0 ) + $r['changed'];
							update_option( 'ecommoda_ss_recalc_run', $run, false );
							if ( $r['done'] ) {
								ecommoda_ss_note_full_recalc( $run['processed'], $run['changed'], 'tool' );
							}
							return ecommoda_ss_rest_resp(
								array(
									'ok'          => true,
									'processed'   => $r['processed'],
									'changed'     => $r['changed'],
									'next_offset' => $r['next_offset'],
									'done'        => $r['done'],
									'total'       => $r['total'],
									'run_processed' => $run['processed'],
									'run_changed'   => $run['changed'],
								)
							);
						} catch ( \Throwable $e ) {
							return ecommoda_ss_rest_err( 'ec_recalc_failed', $e->getMessage(), 500 );
						}
					},
				)
			);
		}
	);

}
