# DNS Configuration Guide (Namecheap)

Generic guide for configuring DNS with Namecheap. Replace `your-domain.com` with your actual domain.

## Simple Solution - No nginx Required

This method configures the redirect directly in Namecheap, **without any server configuration**.

---

## Steps

### 1. Access DNS Configuration

1. Log in to [namecheap.com](https://www.namecheap.com)
2. Click **"Domain List"** in the left menu
3. Find your domain in the list
4. Click the **"Manage"** button (to the right of the domain)

### 2. Go to Advanced DNS

1. Click the **"Advanced DNS"** tab at the top of the page

### 3. Remove Old Records (if necessary)

If you see **A Record** or **CNAME Record** entries for the root domain, **remove them**:
- Click the **trash icon** to the right of each record
- Confirm deletion

**Note**: A/CNAME records conflict with URL Redirect Records.

### 4. Add Redirect for Root Domain (@)

1. Click **"Add New Record"**
2. Select **"URL Redirect Record"**
3. Fill in:
   ```
   Type: URL Redirect Record
   Host: @
   Value: https://your-domain.com
   Type: Unmasked
   TTL: Automatic
   ```
4. Click the checkmark to save

### 5. Add Redirect for www (optional)

1. Click **"Add New Record"** again
2. Select **"URL Redirect Record"**
3. Fill in:
   ```
   Type: URL Redirect Record
   Host: www
   Value: https://your-domain.com
   Type: Unmasked
   TTL: Automatic
   ```
4. Click the checkmark to save

---

## DNS Propagation

- **Average**: 15-30 minutes
- **Maximum**: 48 hours
- **Verification**: Use [whatsmydns.net](https://www.whatsmydns.net)

---

## A Record Setup (for server hosting)

To point a domain to your server IP:

1. Add **A Record**: Host `@`, Value `YOUR_SERVER_IP`, TTL Automatic
2. Add **A Record**: Host `www`, Value `YOUR_SERVER_IP`, TTL Automatic
