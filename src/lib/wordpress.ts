// src/lib/wordpress.ts
import blogKeywordsMap from '../data/blog-keywords.json';
import { getProductUrl } from './products';

interface WPGraphQLParams {
  query: string;
  variables?: object;
}

const wpCache = new Map<string, { data: any; expiresAt: number }>();
const inFlightRequests = new Map<string, Promise<any>>();
const WP_CACHE_TTL_MS = 5 * 60 * 1000; // 5 minutes

// 1. THE CORE FETCHER
export async function wpquery({ query, variables = {} }: WPGraphQLParams) {
  const wpUrl = "https://dashboard.sakrt.in/graphql";
  const cacheKey = JSON.stringify({ query, variables });
  const cached = wpCache.get(cacheKey);
  if (cached && cached.expiresAt > Date.now()) {
    return cached.data;
  }

  const existingRequest = inFlightRequests.get(cacheKey);
  if (existingRequest) {
    return existingRequest;
  }

  const requestPromise = (async () => {
    try {
      const response = await fetch(wpUrl, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        signal: AbortSignal.timeout(20000),
        body: JSON.stringify({
          query,
          variables,
        }),
      });

      if (!response.ok) {
        console.error("[GraphQL Network Error]:", await response.text());
        return cached ? cached.data : { posts: { nodes: [], pageInfo: { hasNextPage: false, endCursor: null } } };
      }

      const json = await response.json();

      if (json.errors) {
        console.error("[GraphQL Errors]:", json.errors);
        return cached ? cached.data : { posts: { nodes: [], pageInfo: { hasNextPage: false, endCursor: null } } };
      }

      wpCache.set(cacheKey, { data: json.data, expiresAt: Date.now() + WP_CACHE_TTL_MS });
      return json.data;
    } catch (error) {
      console.error("Fetch API Error:", error);
      return cached ? cached.data : { posts: { nodes: [], pageInfo: { hasNextPage: false, endCursor: null } } };
    } finally {
      inFlightRequests.delete(cacheKey);
    }
  })();

  inFlightRequests.set(cacheKey, requestPromise);
  return requestPromise;
}

// 2. TYPESCRIPT INTERFACES
export interface WPPageInfo {
  hasNextPage: boolean;
  endCursor: string | null;
}

export interface WPPostNode {
  databaseId: number;
  slug: string;
  date: string;
  title: string;
  excerpt: string;
  featuredImage?: {
    node: {
      sourceUrl: string;
      altText: string;
    }
  };
}

export interface WPPaginatedResponse {
  pageInfo: WPPageInfo;
  nodes: WPPostNode[];
}

// 3. THE PAGINATION FUNCTION
export async function getPaginatedPosts(
  first: number = 9, 
  after: string = ""
): Promise<WPPaginatedResponse> {
  
  const query = `
    query GetPaginatedPosts($first: Int!, $after: String) {
      posts(
        first: $first, 
        after: $after, 
        where: { orderby: { field: DATE, order: DESC } }
      ) {
        pageInfo {
          hasNextPage
          endCursor
        }
        nodes {
          databaseId
          slug
          date
          title
          excerpt
          featuredImage {
            node {
              sourceUrl
              altText
            }
          }
        }
      }
    }
  `;

  const data = await wpquery({ 
    query, 
    variables: { first, after } 
  });

  return data?.posts || { 
    nodes: [], 
    pageInfo: { hasNextPage: false, endCursor: null } 
  };
}

// 4. URL SLUG AND BLOG URL HELPERS
export function slugifyCategory(category?: string): string {
  if (!category) return 'general';
  return category
    .toString()
    .toLowerCase()
    .trim()
    .replace(/\s+/g, '-')
    .replace(/[^\w-]+/g, '')
    .replace(/--+/g, '-')
    .replace(/^-+/, '')
    .replace(/-+$/, '') || 'general';
}

export function getBlogUrl(postOrCategory: any, maybeSlug?: string): string {
  if (typeof postOrCategory === 'string' && maybeSlug) {
    const categorySlug = slugifyCategory(postOrCategory);
    const postSlug = maybeSlug.replace(/^\/+|\/+$/g, '');
    return `/blog/${categorySlug}/${postSlug}/`;
  }

  const post = postOrCategory;
  if (!post) return '/blog/';
  const categoryName = post.categories?.nodes?.[0]?.name || post.category || 'general';
  const categorySlug = slugifyCategory(categoryName);
  const postSlug = (post.slug || '').replace(/^\/+|\/+$/g, '');
  return `/blog/${categorySlug}/${postSlug}/`;
}

// 5. WORDPRESS BLOG KEYWORD HELPER
export function getWordPressBlogKeywords(post: any): string | undefined {
  if (!post) return undefined;

  // 1. Check mapped focus keywords fetched directly from WordPress Rank Math
  if (post.slug && post.slug in blogKeywordsMap) {
    const kw = (blogKeywordsMap as Record<string, string>)[post.slug];
    if (kw && kw.trim()) {
      return kw.trim();
    }
  }

  // 2. Check embedded schema in WordPress post content
  if (post.content) {
    const contentMatch = post.content.match(/"keywords"\s*:\s*"([^"]+)"/i);
    if (contentMatch && contentMatch[1]?.trim()) {
      return contentMatch[1].trim();
    }
  }

  return undefined;
}

// 6. ELEMENTOR FORM SUBMISSION HELPER
export async function submitToWordPressElementor(data: Record<string, any>) {
  // If a dedicated webhook URL is set in environment, use it
  const webhookUrl = import.meta.env.WORDPRESS_FORM_WEBHOOK_URL;
  if (webhookUrl) {
    try {
      const response = await fetch(webhookUrl, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(data),
      });
      const resText = await response.text();
      console.log("[WordPress Webhook Response]:", response.status, resText);
      return { success: response.ok, status: response.status, data: resText };
    } catch (err: any) {
      console.error("[WordPress Webhook Sync Error]:", err);
      return { success: false, error: err?.message || "Webhook error" };
    }
  }

  // Native Elementor Form Submission via admin-ajax.php
  const wpAjaxUrl = "https://dashboard.sakrt.in/wp-admin/admin-ajax.php";

  const isPopup = data.form_type === "popup" || String(data.post_id) === "8587";
  const wpPostId = data.post_id || (isPopup ? "8587" : "385");
  // Page 385 (Contact Us) Elementor Form Widget ID: 334df9c
  // Post 8587 (Popup Enquiry) Elementor Form Widget ID: 9d710be
  const wpFormId = data.form_id || (isPopup ? "9d710be" : "334df9c");

  const params = new URLSearchParams();
  params.append("action", "elementor_pro_forms_send_form");
  params.append("post_id", String(wpPostId));
  params.append("queried_id", String(wpPostId));
  params.append("form_id", String(wpFormId));
  params.append("referer_title", isPopup ? "Product Popup Enquiry" : "Contact Us");
  params.append("page_url", isPopup ? "https://sakrt.in/" : "https://sakrt.in/contact-us/");

  const name = data.name || data.fullName || "";
  const phone = data.phone || data.phoneNumber || "";
  const company = data.company || data.companyName || "";
  const email = data.email || data.businessEmail || "";
  const productName = data.product_name || data.productName || "";
  const itemQuantity = data.item_quantity || data.itemQuantity || "";
  const message = data.message || "";

  // 1. Standard field IDs (matched to Contact Us - Page 385)
  if (name) params.append("form_fields[name]", String(name));
  if (phone) params.append("form_fields[phone]", String(phone));
  if (company) params.append("form_fields[company]", String(company));
  if (email) params.append("form_fields[email]", String(email));
  if (productName) params.append("form_fields[product_name]", String(productName));
  if (itemQuantity) params.append("form_fields[item_quantity]", String(itemQuantity));
  if (message) params.append("form_fields[message]", String(message));

  // 2. Specific field IDs (matched to Elementor Popup Form - Template 8587)
  if (name) params.append("form_fields[fullName]", String(name));
  if (phone) params.append("form_fields[phoneNumber]", String(phone));
  if (company) params.append("form_fields[companyName]", String(company));
  if (email) params.append("form_fields[businessEmail]", String(email));
  if (productName) params.append("form_fields[productName]", String(productName));
  if (itemQuantity) params.append("form_fields[itemQuantity]", String(itemQuantity));

  try {
    const response = await fetch(wpAjaxUrl, {
      method: "POST",
      headers: {
        "Content-Type": "application/x-www-form-urlencoded; charset=UTF-8",
        "Referer": isPopup ? "https://dashboard.sakrt.in/" : "https://dashboard.sakrt.in/contact-us/",
        "Origin": "https://dashboard.sakrt.in",
        "X-Requested-With": "XMLHttpRequest",
        "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
      },
      body: params.toString(),
    });

    const resultText = await response.text();
    let isSuccess = response.ok;
    try {
      const parsed = JSON.parse(resultText);
      if (parsed && typeof parsed.success === "boolean") {
        isSuccess = parsed.success;
      }
    } catch (_) {}

    console.log("[WordPress Elementor Response]:", {
      status: response.status,
      success: isSuccess,
      body: resultText,
    });

    return { success: isSuccess, status: response.status, data: resultText };
  } catch (error: any) {
    console.error("[WordPress Elementor Form Sync Error]:", error);
    return { success: false, error: error?.message || "Unknown error" };
  }
}

const LEGACY_PAGE_ROUTE_MAP: Record<string, string> = {
  "home": "/",
  "about": "/about/",
  "about-us": "/about/",
  "contact": "/contact-us/",
  "contact-us": "/contact-us/",
  "shop": "/compostable-product/",
  "products": "/compostable-product/",
  "compostable-product": "/compostable-product/",
  "faq": "/compostable-product/",
  "our-certifications": "/our-certifications/",
  "cpcb-certified-biodegradable-compostable-products": "/our-certifications/",
  "media": "/media/",
  "site-map": "/site-map/",
  "blog": "/blog/",
  "biodegradable-plastic-water-bottle": "/compostable-product/biodegradable-water-bottles/",
  "biodegradable-water-bottles-mangalore": "/compostable-product/biodegradable-water-bottles/",
  "eco-friendly-water-bottle-bangalore": "/compostable-product/biodegradable-water-bottles/",
  "compostable-products-manufacturer-rajasthan": "/compostable-products-manufacturer-in-rajasthan/",
};

const PRODUCT_CATEGORY_SLUGS = new Set([
  "carry-bags",
  "compostable-films",
  "compostable-pouches",
  "food-packaging-boxes",
]);

const LEGACY_PRODUCT_SLUG_MAP: Record<string, string> = {
  "carry-bags-india": "/compostable-product/carry-bag/",
  "compostable-products-food-packing-container": "/compostable-product/food-container-box/",
  "food-containers": "/compostable-product/food-container-box/",
  "top-10-compostable-product-manufacturers-in-india-sakrt": "/blog/compostable-plastics/top-compostable-products-manufacturers-in-india/",
};

const BROKEN_BLOG_SLUG_MAP: Record<string, string> = {
  "microplastics-and-their-impact-on-health-and-daily-life": "/blog/waste-management/microplastics-and-their-impact-on-health/",
  "benefits-of-reducing-plastic-waste-for-business": "/blog/compostable-plastics/plastic-waste-reduction-for-business/",
  "micro-plastic-biodegradable-products-compostable-packaging": "/blog/compostable-plastics/get-rid-from-microplastics/",
  "compostable-bags-for-indian-environment": "/blog/compostable-plastics/compostable-carry-bags-in-india/",
  "remove-single-use-plastic-impact-solutions": "/blog/waste-management/reduce-impact-of-single-use-plastic/",
  "biodegradable-tablewares": "/blog/food-packaging/tableware-products-compostable-materials/",
  "market-trends-driving-the-growth-of-compostable-materials": "/blog/compostable-plastics/compostable-materials-trends/",
  "how-brands-are-going-green-with-certified-compostable-products-in-eco-friendly-packaging": "/blog/compostable-plastics/why-brands-choose-eco-friendly-compostable-packaging/",
};

/**
 * Rewrites WordPress internal links in post HTML so every product, category,
 * location, page, and blog link points to a valid Astro route with zero 404s.
 */
export function rewriteWordPressContentLinks(html: string): string {
  if (!html) return "";

  return html.replace(/href="([^"]+)"/gi, (match: string, url: string) => {
    if (url.startsWith("http") && !url.includes("sakrt.in")) return match;
    if (url.startsWith("#") || url.startsWith("mailto:") || url.startsWith("tel:")) return match;
    if (url.includes("wp-content") || url.match(/\.(jpg|jpeg|png|webp|pdf|zip)$/i)) return match;

    let path = url;
    if (url.startsWith("http")) {
      try {
        path = new URL(url).pathname;
      } catch {
        return match;
      }
    } else {
      path = path.split("?")[0].split("#")[0];
    }

    const segments = path.split("/").filter(Boolean);
    if (segments.length === 0) return 'href="/"';

    const firstSegment = segments[0].toLowerCase();
    const lastSegment = segments[segments.length - 1].toLowerCase();

    if (segments.length === 1 && LEGACY_PAGE_ROUTE_MAP[lastSegment]) {
      return `href="${LEGACY_PAGE_ROUTE_MAP[lastSegment]}"`;
    }

    if (firstSegment === "compostable-product") {
      if (segments.length === 1) return 'href="/compostable-product/"';
      if (LEGACY_PRODUCT_SLUG_MAP[lastSegment]) {
        return `href="${LEGACY_PRODUCT_SLUG_MAP[lastSegment]}"`;
      }
      if (PRODUCT_CATEGORY_SLUGS.has(lastSegment)) {
        return `href="/compostable-product/${lastSegment}/"`;
      }
      return `href="${getProductUrl(lastSegment)}"`;
    }

    if (firstSegment.startsWith("compostable-products-manufacturer-in-")) {
      return `href="/${firstSegment}/"`;
    }

    if (LEGACY_PAGE_ROUTE_MAP[lastSegment] && firstSegment !== "blog") {
      return `href="${LEGACY_PAGE_ROUTE_MAP[lastSegment]}"`;
    }

    if (path.includes("category/")) {
      return `href="/blog/category/${encodeURIComponent(lastSegment)}/"`;
    }

    if (BROKEN_BLOG_SLUG_MAP[lastSegment]) {
      return `href="${BROKEN_BLOG_SLUG_MAP[lastSegment]}"`;
    }

    if (firstSegment === "blog" && segments.length >= 3) {
      return `href="/blog/${segments[1].toLowerCase()}/${lastSegment}/"`;
    }

    return `href="/blog/${lastSegment}/"`;
  });
}
