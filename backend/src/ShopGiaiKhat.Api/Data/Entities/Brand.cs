namespace ShopGiaiKhat.Api.Data.Entities;

public class Brand
{
    public int Id { get; set; }
    public string Name { get; set; } = string.Empty;
    public string CountryCode { get; set; } = string.Empty;

    public Country Country { get; set; } = null!;
    public ICollection<Product> Products { get; set; } = new List<Product>();
}
